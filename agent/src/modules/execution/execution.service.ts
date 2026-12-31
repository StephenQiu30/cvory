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

function settlement(result: Completion, config: ModelConfig): Settlement {
  const { inputTokens, outputTokens, requestId } = result;
  if (
    !Number.isSafeInteger(inputTokens) ||
    !Number.isSafeInteger(outputTokens) ||
    inputTokens < 0 ||
    outputTokens < 0 ||
    inputTokens > config.contextWindow ||
    outputTokens > MAX_OUTPUT ||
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
    const ready =
      config &&
      process.env.AGENT_BACKEND_URL &&
      (config.local || process.env.AGENT_MODEL_API_KEY);
    if (Date.now() >= this.maintenanceAt) {
      await this.queue.recover();
      if (ready) {
        await this.queue.heartbeat(config);
      }
      this.maintenanceAt = Date.now() + 5000;
    }
    if (!ready) {
      this.schedule(5000);
      return;
    }
    const run = await this.queue.claim(config);
    if (run && !this.stopped) {
      await this.process(run, config);
    }
    this.schedule(run ? 0 : IDLE_MS);
  }
  private async process(run: Run, config: ModelConfig): Promise<void> {
    const stop = new AbortController();
    this.active = stop;
    const signal = AbortSignal.any([
      stop.signal,
      AbortSignal.timeout(TIMEOUT_MS),
    ]);
    let busy = false;
    let dispatched = false;
    const renew = setInterval(() => {
      if (busy || signal.aborted) {
        return;
      }
      busy = true;
      void (async () => {
        await this.queue.heartbeat(config);
        if (
          !(await this.queue.renewLease(run)) ||
          !(await authorized(run, signal))
        ) {
          stop.abort();
        }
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
      const result = await this.pi.generate(input, selected, signal);
      const outcome = settlement(result, selected);
      if (result.complete && outcome.usage && (await authorized(run, signal))) {
        try {
          outcome.candidate = parseCandidate(input, result.text);
          outcome.status = 'succeeded';
          delete outcome.code;
        } catch {
          outcome.code = 'invalid_response';
        }
      }
      signal.throwIfAborted();
      await this.queue.finish(run, outcome);
    } catch {
      await this.queue.finish(
        run,
        dispatched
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
