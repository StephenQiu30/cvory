import {
  Injectable,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
  HttpException,
  GoneException,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import { Prisma, type Run } from '../../generated/prisma/client.js';
import {
  modelConfig,
  selectModel,
  MAX_AGE_SECONDS,
  type ModelConfig,
} from '../../config/model.config.js';
import { digest, seal, open } from './payload.js';
import { userMaterial } from '../resume/index.js';
import type { Submission, RunResult } from './run-contract.js';

export type Tx = Prisma.TransactionClient;
export function snapshot(run: Run): RunResult {
  return {
    run_id: run.id,
    status: run.status,
    last_seq: run.lastSeq,
    expires_at: run.expiresAt.toISOString(),
    error_code: run.errorCode ?? undefined,
  };
}
export async function recordEvent(tx: Tx, run: Run): Promise<void> {
  await tx.runEvent.create({
    data: {
      runId: run.id,
      seq: run.lastSeq,
      status: run.status,
      errorCode: run.errorCode,
    },
  });
}
export async function release(
  tx: Tx,
  run: Run,
  charged: bigint
): Promise<void> {
  await tx.budget.update({
    where: { subject_period: { subject: run.subject, period: run.period } },
    data: {
      reserved: { decrement: run.reserved },
      used: { increment: charged },
    },
  });
}
@Injectable()
export class RunsService {
  constructor(private readonly database: PrismaService) {}
  async checkSchema(): Promise<void> {
    await this.database.$transaction([
      this.database.run.findFirst({
        select: {
          id: true,
          period: true,
          reserved: true,
          expiresAt: true,
          errorCode: true,
        },
      }),
      this.database.runEvent.findFirst({ select: { seq: true } }),
      this.database.payload.findFirst({ select: { runId: true } }),
      this.database.invocation.findFirst({ select: { seq: true } }),
      this.database.budget.findFirst({
        select: { period: true, attempts: true },
      }),
      this.database.workerState.findFirst({ select: { revision: true } }),
    ]);
  }
  async policy(): Promise<ModelConfig['policy']> {
    const config = modelConfig();
    if (
      !config ||
      !(await this.database.workerState.findFirst({
        where: {
          revision: config.policy.revision,
          lastSeen: { gt: new Date(Date.now() - 30000) },
        },
      }))
    ) {
      throw new ServiceUnavailableException();
    }
    return config.policy;
  }
  async create(subject: string, body: Submission): Promise<RunResult> {
    const id = body.run_id;
    const requestDigest = digest(body);
    const existing = await this.database.run.findUnique({ where: { id } });
    if (existing) {
      if (
        existing.subject !== subject ||
        existing.requestDigest !== requestDigest
      ) {
        throw new ConflictException();
      }
      if (existing.cancelAt || existing.expiresAt <= new Date()) {
        throw new GoneException();
      }
      return snapshot(existing);
    }
    const config = modelConfig();
    if (!config) {
      throw new ServiceUnavailableException();
    }
    const policy = await this.policy();
    if (Buffer.byteLength(userMaterial(body.input)) > policy.max_input_bytes) {
      throw new HttpException('Input exceeds model window', 422);
    }
    const expiresAt = new Date(body.expires_at);
    if (
      policy.revision !== body.policy_revision ||
      !selectModel(config, body.input.model) ||
      expiresAt.getTime() > Date.now() + MAX_AGE_SECONDS * 1000 + 5000
    ) {
      throw new ConflictException();
    }
    if (expiresAt <= new Date()) {
      throw new GoneException();
    }
    const period = new Date().toISOString().slice(0, 10);
    const reserved = BigInt(policy.max_cost_micros);
    return this.database.$transaction(async (tx) => {
      // Serialize budget reservations per subject. Recheck the id after acquiring the row lock.
      const budget = await tx.budget.upsert({
        where: { subject_period: { subject, period } },
        create: { subject, period, limit: config.dailyLimit },
        update: { limit: config.dailyLimit },
      });
      const prior = await tx.run.findUnique({ where: { id } });
      if (prior) {
        if (
          prior.subject !== subject ||
          prior.requestDigest !== requestDigest
        ) {
          throw new ConflictException();
        }
        if (prior.cancelAt || prior.expiresAt <= new Date()) {
          throw new GoneException();
        }
        return snapshot(prior);
      }
      if (
        budget.attempts >= config.dailyRuns ||
        budget.used + budget.reserved + reserved > budget.limit
      ) {
        throw new HttpException('Daily limit reached', 429);
      }
      await tx.budget.update({
        where: { subject_period: { subject, period } },
        data: { attempts: { increment: 1 }, reserved: { increment: reserved } },
      });
      const run = await tx.run.create({
        data: {
          id,
          subject,
          period,
          reserved,
          expiresAt,
          requestDigest,
          resumeId: body.resume_id,
          expectedVersion: body.expected_version,
          target: body.target,
          consentId: id,
          capability: body.input.capability,
          policyVersion: policy.revision,
          idempotencyKey: id,
          lastSeq: 1,
          payload: {
            create: {
              keyVersion: 'v1',
              expiresAt,
              inputCiphertext: seal(`${id}/input`, body.input),
            },
          },
        },
      });
      await recordEvent(tx, run);
      return snapshot(run);
    });
  }
  async read(subject: string, id: string): Promise<RunResult> {
    const run = await this.database.run.findFirst({
      where: { id, subject },
      include: { payload: true },
    });
    if (!run) {
      throw new NotFoundException();
    }
    if (run.cancelAt || run.expiresAt <= new Date()) {
      throw new GoneException();
    }
    const result = snapshot(run);
    if (run.status === 'succeeded' && run.payload?.resultCiphertext) {
      result.candidate = open(`${id}/result`, run.payload.resultCiphertext);
    }
    return result;
  }

  /** Revoke access and erase either payload, even if completion won the race. */
  async revoke(subject: string, id: string): Promise<void> {
    await this.database.$transaction(async (tx) => {
      const found = await tx.$queryRaw<
        Array<{ id: string }>
      >`SELECT id FROM runs WHERE id=${id}::uuid AND subject=${subject} FOR UPDATE`;
      if (!found.length) {
        return;
      }
      const run = await tx.run.findUniqueOrThrow({
        where: { id },
        include: { invocations: true },
      });
      if (run.status === 'running' || run.status === 'queued') {
        if (run.invocations.length) {
          await tx.invocation.updateMany({
            where: { runId: id, settlement: 'pending' },
            data: { settlement: 'unknown' },
          });
        } else {
          await release(tx, run, 0n);
        }
        const stopped = await tx.run.update({
          where: { id },
          data: {
            cancelAt: new Date(),
            status: 'cancelled',
            lastSeq: { increment: 1 },
            leaseUntil: null,
          },
        });
        await recordEvent(tx, stopped);
      } else if (!run.cancelAt) {
        await tx.run.update({ where: { id }, data: { cancelAt: new Date() } });
      }
      await tx.payload.deleteMany({ where: { runId: id } });
    });
  }
}
