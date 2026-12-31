import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { Run } from '../../generated/prisma/client.js';
import { type ModelConfig } from '../../config/model.config.js';
import { recordEvent, release, type Tx } from './runs.service.js';
import { open, seal } from './payload.js';

const leaseSeconds = 20;
export interface Settlement {
  status: 'succeeded' | 'failed' | 'execution_unknown';
  code?: string;
  candidate?: unknown;
  usage?: {
    inputTokens: number;
    outputTokens: number;
    requestId?: string;
    charged: bigint;
  };
}

function cost(usage: NonNullable<Settlement['usage']>) {
  return {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    providerRequestId: usage.requestId,
    charged: usage.charged,
  };
}

@Injectable()
export class QueueService {
  constructor(private readonly db: PrismaService) {}
  async heartbeat(config: ModelConfig): Promise<void> {
    const { revision } = config.policy;
    const lastSeen = new Date();
    await this.db.workerState.upsert({
      where: { revision },
      create: { revision, lastSeen },
      update: { lastSeen },
    });
  }
  async claim(config: ModelConfig): Promise<Run | undefined> {
    return this.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ id: string }>>`
 SELECT id FROM runs WHERE status='queued' AND expires_at>now() AND policy_version=${config.policy.revision}
 ORDER BY created_at,id LIMIT 1 FOR UPDATE SKIP LOCKED`;
      const row = rows.at(0);
      if (!row) {
        return undefined;
      }
      await tx.$executeRaw`UPDATE runs SET lease_until=now()+${leaseSeconds}*interval '1 second' WHERE id=${row.id}::uuid`;
      const run = await tx.run.update({
        where: { id: row.id },
        data: {
          status: 'running',
          attempt: { increment: 1 },
          lastSeq: { increment: 1 },
        },
      });
      await recordEvent(tx, run);
      return run;
    });
  }
  async input(run: Run): Promise<unknown> {
    const payload = await this.db.payload.findUnique({
      where: { runId: run.id },
    });
    if (!payload?.inputCiphertext) {
      throw new Error('Payload not available');
    }
    return open(`${run.id}/input`, payload.inputCiphertext);
  }
  private async renew(tx: Tx, run: Run): Promise<boolean> {
    const changed =
      await tx.$executeRaw`UPDATE runs SET lease_until=now()+${leaseSeconds}*interval '1 second'
 WHERE id=${run.id}::uuid AND status='running' AND attempt=${run.attempt}
 AND cancel_at IS NULL AND lease_until>now() AND expires_at>now()`;
    return changed === 1;
  }
  async renewLease(run: Run): Promise<boolean> {
    return this.renew(this.db, run);
  }
  async dispatch(run: Run, config: ModelConfig): Promise<boolean> {
    return this.db.$transaction(async (tx) => {
      if (!(await this.renew(tx, run))) {
        return false;
      }
      await tx.invocation.create({
        data: {
          runId: run.id,
          seq: 1,
          model: config.policy.model,
          priceVersion: config.policy.revision,
          reserved: run.reserved,
          settlement: 'pending',
        },
      });
      return true;
    });
  }
  async finish(run: Run, outcome: Settlement): Promise<void> {
    await this.db.$transaction(async (tx) => {
      if (!(await this.renew(tx, run))) {
        // Cancellation can win after delivery. A matching receipt settles once,
        // without restoring a lease, a result or the revoked payload.
        if (outcome.usage) {
          const settled = await tx.invocation.updateMany({
            where: {
              runId: run.id,
              settlement: 'unknown',
              run: { status: 'cancelled', attempt: run.attempt },
            },
            data: { settlement: 'settled', ...cost(outcome.usage) },
          });
          if (settled.count) {
            await release(tx, run, outcome.usage.charged);
          }
        }
        return;
      }
      await this.settle(tx, run, outcome);
    });
  }
  private async settle(tx: Tx, run: Run, outcome: Settlement): Promise<void> {
    const { status, usage, candidate, code } = outcome;
    if (status !== 'execution_unknown') {
      await release(tx, run, usage?.charged ?? 0n);
    }
    await tx.invocation.updateMany({
      where: { runId: run.id, settlement: 'pending' },
      data: {
        settlement: usage ? 'settled' : 'unknown',
        ...(usage ? cost(usage) : {}),
      },
    });
    if (status === 'succeeded') {
      await tx.payload.update({
        where: { runId: run.id },
        data: {
          inputCiphertext: null,
          resultCiphertext: seal(`${run.id}/result`, candidate),
        },
      });
    } else {
      await tx.payload.deleteMany({ where: { runId: run.id } });
    }
    const done = await tx.run.update({
      where: { id: run.id },
      data: {
        status,
        errorCode: code ?? null,
        leaseUntil: null,
        lastSeq: { increment: 1 },
      },
    });
    await recordEvent(tx, done);
  }

  /** A recorded send intent is never reissued, including after process death. */
  async recover(): Promise<void> {
    await this.db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ id: string; expired: boolean }>>`
 SELECT id,expires_at<=now() AS expired FROM runs
 WHERE (status='running' AND lease_until<=now()) OR (status IN ('queued','running') AND expires_at<=now())
 ORDER BY expires_at LIMIT 20 FOR UPDATE SKIP LOCKED`;
      for (const row of rows) {
        const run = await tx.run.findUniqueOrThrow({
          where: { id: row.id },
          include: { invocations: true },
        });
        if (run.invocations.length) {
          await this.settle(tx, run, {
            status: 'execution_unknown',
            code: 'dispatch_unknown',
          });
        } else if (row.expired || run.attempt >= 3) {
          await this.settle(tx, run, {
            status: 'failed',
            code: row.expired ? 'expired' : 'lease_exhausted',
          });
        } else {
          const queued = await tx.run.update({
            where: { id: row.id },
            data: {
              status: 'queued',
              leaseUntil: null,
              lastSeq: { increment: 1 },
            },
          });
          await recordEvent(tx, queued);
        }
      }
    });
    await this.db.payload.deleteMany({
      where: { expiresAt: { lte: new Date() } },
    });
  }
}
