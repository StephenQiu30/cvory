import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { setTimeout as delay } from 'node:timers/promises';
import { KafkaJSProtocolError, type KafkaMessage } from 'kafkajs';
import { RedisService, createKafka } from '../../core';
import { RENDER_TOPIC } from './exports.constants';

const hourKey = (time: number) =>
  `cvory:render:hour:${Math.floor(time / 3600000)}`;
interface Counts {
  render_success: number | null;
  render_failed: number | null;
}

function outcome(value: Buffer | null): 'success' | 'failed' | undefined {
  if (!value || value.length > 512) return;
  try {
    const row: unknown = JSON.parse(value.toString());
    if (
      !row ||
      typeof row !== 'object' ||
      !('format' in row) ||
      !('duration_ms' in row) ||
      !('status' in row) ||
      !('running' in row) ||
      !('queued' in row)
    )
      return;
    if (
      typeof row.format !== 'string' ||
      typeof row.status !== 'number' ||
      Object.keys(row).length !== 5 ||
      !['pdf', 'docx', 'png'].includes(row.format) ||
      ![row.status, row.duration_ms, row.running, row.queued].every(
        (n) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
      ) ||
      row.status < 200 ||
      row.status > 599
    )
      return;
    return row.status < 300 ? 'success' : 'failed';
  } catch {
    return;
  }
}

// One consumer group across instances. Only anonymous counts survive in Redis.
@Injectable()
export class RenderStats implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RenderStats.name);
  private readonly consumer = createKafka('cvory-monitor', 10000).consumer({
    groupId: 'cvory-render-stats',
    allowAutoTopicCreation: true,
    retry: { retries: 5, restartOnFailure: () => Promise.resolve(false) },
  });
  private heartbeat = 0;
  private stopped = false;
  private retry?: NodeJS.Timeout;
  private starting?: Promise<void>;

  constructor(private readonly redis: RedisService) {}

  onModuleInit(): void {
    const c = this.consumer;
    const alive = () => {
      this.heartbeat = Date.now();
    };
    c.on(c.events.GROUP_JOIN, alive);
    c.on(c.events.HEARTBEAT, alive);
    c.on(c.events.DISCONNECT, () => {
      this.heartbeat = 0;
    });
    c.on(c.events.CRASH, ({ payload }) => {
      if (!payload.restart) this.scheduleRetry();
    });
    this.starting = this.start();
  }

  private async subscribe(): Promise<void> {
    // Auto-creation can precede metadata propagation on a fresh broker.
    const delays = [100, 300, 900];
    for (let attempt = 0; ; attempt++) {
      if (this.stopped) return;
      try {
        await this.consumer.subscribe({
          topic: RENDER_TOPIC,
          fromBeginning: true,
        });
        return;
      } catch (error) {
        if (
          attempt >= delays.length ||
          !(error instanceof KafkaJSProtocolError) ||
          error.type !== 'UNKNOWN_TOPIC_OR_PARTITION'
        )
          throw error;
        await delay(delays[attempt]);
      }
    }
  }

  private async start(): Promise<void> {
    try {
      await this.consumer.connect();
      await this.subscribe();
      if (this.stopped) return;
      await this.consumer.run({
        eachMessage: async ({ message }) => this.consume(message),
      });
    } catch {
      await this.consumer.disconnect().catch(() => undefined);
      this.scheduleRetry();
    }
  }

  private scheduleRetry(): void {
    this.heartbeat = 0;
    if (this.stopped || this.retry) return;
    this.logger.warn(
      'Render metrics consumer unavailable, retrying in 30 seconds'
    );
    this.retry = setTimeout(() => {
      this.retry = undefined;
      if (!this.stopped) this.starting = this.start();
    }, 30000);
    this.retry.unref();
  }

  private async consume(message: KafkaMessage): Promise<void> {
    const field = outcome(message.value);
    const key = hourKey(Number(message.timestamp));
    if (!field || key !== hourKey(Date.now())) return;
    const results = await this.redis
      .multi()
      .hincrby(key, field, 1)
      .expire(key, 7200)
      .exec();
    if (!results || results.some(([err]) => err))
      throw new Error('Cannot aggregate render metrics');
  }

  checkConsumer(): void {
    if (Date.now() - this.heartbeat > 15000)
      throw new Error('No recent consumer heartbeat');
  }

  async current(): Promise<Counts> {
    const empty = { render_success: null, render_failed: null };
    try {
      const [success, failed] = await this.redis.hmget(
        hourKey(Date.now()),
        'success',
        'failed'
      );
      if (success === null && failed === null) return empty;
      return { render_success: Number(success), render_failed: Number(failed) };
    } catch {
      return empty;
    }
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.retry);
    await this.starting;
    await this.consumer.disconnect();
  }
}
