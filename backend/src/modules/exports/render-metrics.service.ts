import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Kafka, logLevel, type Producer } from 'kafkajs';
import { readEnv } from '../../config';
import type { ExportFormat } from './exports.constants';

const TOPIC = 'cvory.render.metrics';

// Best-effort telemetry only. Never enqueue drafts or block downloads on Kafka.
@Injectable()
export class RenderMetrics implements OnModuleDestroy {
  private readonly logger = new Logger(RenderMetrics.name);
  private readonly producer: Producer;
  private connecting?: Promise<void>;
  private readonly pending = new Set<Promise<void>>();
  private retryAfter = 0;

  constructor() {
    const brokers = readEnv('KAFKA_BROKERS', '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!brokers.length) brokers.push('127.0.0.1:9092');
    this.producer = new Kafka({
      clientId: 'cvory-render',
      brokers,
      logLevel: logLevel.NOTHING,
      connectionTimeout: 1000,
      requestTimeout: 3000,
      retry: { retries: 1 },
    }).producer({ allowAutoTopicCreation: true });
  }

  record(
    format: ExportFormat,
    status: number,
    elapsed: number,
    queue: { running: number; queued: number }
  ): void {
    const producer = this.producer;
    if (this.pending.size >= 32 || Date.now() < this.retryAfter) return;
    const value = JSON.stringify({
      format,
      status,
      duration_ms: Math.round(elapsed),
      running: queue.running,
      queued: queue.queued,
    });
    this.connecting ??= producer.connect().catch((error: unknown) => {
      this.connecting = undefined;
      throw error;
    });
    const task = this.connecting
      .then(() => producer.send({ topic: TOPIC, messages: [{ value }] }))
      .then(() => undefined)
      .catch(() => {
        if (Date.now() >= this.retryAfter)
          this.logger.warn(
            'Kafka unavailable, dropping render metrics for 30 seconds'
          );
        this.retryAfter = Date.now() + 30000;
      })
      .finally(() => this.pending.delete(task));
    this.pending.add(task);
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled(this.pending);
    await this.producer.disconnect();
  }
}
