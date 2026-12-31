import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import jwt from 'jsonwebtoken';
import type { Run } from '../../generated/prisma/client.js';
import {
  MAX_OUTPUT,
  modelConfig,
  selectModel,
  type ModelConfig,
} from '../../config/model.config.js';
import { RunsService, QueueService, type Settlement } from '../runs/index.js';
import { PiService, type Completion } from './pi.service.js';
import { careerInput, parseCandidate } from '../resume/index.js';

const IDLE_MS = 600;
const RENEW_MS = 2000;
const TIMEOUT_MS = 120000;

/** A live queue without a reachable consent backend cannot accept work. */
async function backendReady(origin: string): Promise<boolean> {
  try {
    const response = await fetch(new URL('/api/health/ready', origin), {
      signal: AbortSignal.timeout(2500),
      redirect: 'error',
    });
    const body: unknown = await response.json();
    return (
      response.ok &&
      typeof body === 'object' &&
      body !== null &&
      'status' in body &&
      body.status === 'ready'
    );
  } catch {
    return false;
  }
}

async function authorized(run: Run, signal: AbortSignal): Promise<boolean> {
  const origin = process.env.AGENT_BACKEND_URL;
  const secret = process.env.AGENT_INTERNAL_SECRET;
  if (!origin || !secret) {
    return false;
  }
  const token = jwt.sign({ run_id: run.id }, secret, {
    algorithm: 'HS256',
    issuer: 'cvory-agent',
    audience: 'cvory-backend',
    subject: run.subject,
    expiresIn: 20,
  });
  const response = await fetch(
    new URL('/api/internal/agent/authorization', origin),
    {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
      redirect: 'error',
    }
  );
  return response.status === 204;
}

function settlement(
  result: Completion,
  config: ModelConfig,
  tailoring: boolean
): Settlement {
  const { inputTokens, outputTokens, requestId } = result;
  if (
    !Number.isSafeInteger(inputTokens) ||
    !Number.isSafeInteger(outputTokens) ||
    inputTokens < 0 ||
    outputTokens < 0 ||
    inputTokens > config.contextWindow * (tailoring ? 2 : 1) ||
    outputTokens > MAX_OUTPUT + (tailoring ? 128 : 0) ||
    (config.policy.max_cost_micros > 0 &&
      (inputTokens === 0 || outputTokens === 0))
  ) {
    return { status: 'execution_unknown', code: 'usage_unknown' };
  }
  const charged = BigInt(
    Math.ceil(
      (config.input * inputTokens + config.output * outputTokens) / 1000
    )
  );
  return {
    status: 'failed',
    code: 'invalid_response',
    usage: { inputTokens, outputTokens, requestId, charged },
  };
}

@Injectable()
export class ExecutionService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(ExecutionService.name);
  private timer?: NodeJS.Timeout;
  private stopped = false;
  private maintenanceAt = 0;
  private callbackReady = false;
  private active?: AbortController;
  private pending?: Promise<void>;
  constructor(
    private readonly runs: RunsService,
    private readonly queue: QueueService,
    private readonly pi: PiService
  ) {}
  async onApplicationBootstrap(): Promise<void> {
    await this.runs.checkSchema();
    this.logger.log(
      modelConfig()
        ? 'Worker ready.'
        : 'Worker ready. Model execution disabled.'
    );
    this.schedule(0);
  }
  private schedule(delay: number): void {
    if (this.stopped) {
      return;
    }
    this.timer = setTimeout(() => {
      this.pending = this.poll().catch(() => {
        this.logger.error('Worker cycle failed');
        this.schedule(3000);
      });
    }, delay);
  }
  private async poll(): Promise<void> {
    const config = modelConfig();
    const origin = process.env.AGENT_BACKEND_URL;
    const ready =
      config && origin && (config.local || process.env.AGENT_MODEL_API_KEY);
    if (Date.now() >= this.maintenanceAt) {
      await this.queue.recover();
      this.callbackReady = Boolean(ready && (await backendReady(origin)));
      if (ready && this.callbackReady) {
        await this.queue.heartbeat(config);
      } else if (ready) {
        this.logger.warn(
          'Backend callback unavailable. Worker heartbeat suspended.'
        );
      }
      this.maintenanceAt = Date.now() + 5000;
    }
    if (!ready || !this.callbackReady || this.stopped) {
      this.schedule(5000);
      return;
    }
    const run = await this.queue.claim(config);
    if (run) {
      await this.process(run, config);
    }
    this.schedule(run ? 0 : IDLE_MS);
  }
  private async process(run: Run, config: ModelConfig): Promise<void> {
    // Shutdown may have started while we were waiting for the claim.
    if (this.stopped) {
      return;
    }
    const stop = new AbortController();
    this.active = stop;
    const signal = AbortSignal.any([
      stop.signal,
      AbortSignal.timeout(TIMEOUT_MS),
    ]);
    let busy = false;
    let dispatched = false;
    let receipt: Settlement['usage'];
    const renew = setInterval(() => {
      if (busy || signal.aborted) {
        return;
      }
      busy = true;
      void (async () => {
        if (
          !(await this.queue.renewLease(run)) ||
          !(await authorized(run, signal))
        ) {
          stop.abort();
          return;
        }
        await this.queue.heartbeat(config);
      })()
        .catch(() => {
          stop.abort();
        })
        .finally(() => {
          busy = false;
        });
    }, RENEW_MS);
    try {
      const { model, ...input } = careerInput.parse(
        await this.queue.input(run)
      );
      const selected = selectModel(config, model);
      if (!selected) {
        await this.queue.finish(run, {
          status: 'failed',
          code: 'model_unavailable',
        });
        return;
      }
      if (!(await authorized(run, signal))) {
        await this.queue.finish(run, {
          status: 'failed',
          code: 'consent_revoked',
        });
        return;
      }
      signal.throwIfAborted();
      dispatched = await this.queue.dispatch(run, selected);
      if (!dispatched) {
        return;
      }
      const result = await this.pi.generate(input, selected, signal, () =>
        authorized(run, signal)
      );
      const outcome = settlement(
        result,
        selected,
        input.capability === 'tailor'
      );
      receipt = outcome.usage;
      if (result.complete && outcome.usage) {
        // Publication is conditional, accounting for a known receipt is not.
        const allowed = await authorized(run, signal).catch(() => undefined);
        if (!allowed || signal.aborted) {
          outcome.code =
            allowed === false ? 'consent_revoked' : 'authorization_unavailable';
        } else {
          try {
            outcome.candidate = parseCandidate(input, result.text);
            outcome.status = 'succeeded';
            delete outcome.code;
          } catch {
            outcome.code = 'invalid_response';
          }
        }
      }
      await this.queue.finish(run, outcome);
    } catch {
      await this.queue.finish(
        run,
        receipt
          ? { status: 'failed', code: 'result_unavailable', usage: receipt }
          : dispatched
            ? { status: 'execution_unknown', code: 'dispatch_unknown' }
            : { status: 'failed', code: 'authorization_unavailable' }
      );
    } finally {
      clearInterval(renew);
      this.active = undefined;
    }
  }
  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    this.active?.abort();
    await this.pending;
  }
}
