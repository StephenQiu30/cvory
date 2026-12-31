import {
  Injectable,
  Logger,
  type OnModuleInit,
  type OnModuleDestroy,
} from '@nestjs/common';
import { type Consumer, type Producer, Partitioners } from 'kafkajs';
import { createKafka, PrismaService } from '../../../core';
import { BossAdapter } from './adapter';
import { BossDiscovery } from './discovery.service';
import { BossDispatch } from './dispatch.service';

export const BOSS_TOPIC = 'cvory.career.boss.attempts.v1';

@Injectable()
export class BossWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BossWorker.name);
  private timer?: NodeJS.Timeout;
  private stopping = false;
  private running?: Promise<void>;
  private consumer?: Consumer;
  private producer?: Producer;
  private restart = false;

  constructor(
    private readonly db: PrismaService,
    private readonly adapter: BossAdapter,
    private readonly discovery: BossDiscovery,
    private readonly dispatch: BossDispatch
  ) {}

  onModuleInit(): void {
    this.schedule();
  }
  private schedule(): void {
    if (this.stopping) {
      return;
    }
    this.timer = setTimeout(
      () => {
        this.running = this.tick()
          .catch(() => {
            this.logger.warn('渠道维护暂不可用，将根据主库状态恢复');
          })
          .finally(() => {
            this.schedule();
          });
      },
      this.adapter.mode === 'off' ? 60000 : 3000
    );
    this.timer.unref();
  }
  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    clearTimeout(this.timer);
    await this.running;
    await this.disconnect();
  }
  private async disconnect(): Promise<void> {
    const p = this.producer;
    const c = this.consumer;
    this.consumer = undefined;
    this.producer = undefined;
    await Promise.allSettled([p?.disconnect(), c?.disconnect()]);
  }
  private async connect(): Promise<Producer> {
    if (this.restart) {
      await this.disconnect();
      this.restart = false;
    }
    if (this.producer) {
      return this.producer;
    }
    const kafka = createKafka('cvory-boss', 10000);
    const consumer = kafka.consumer({
      groupId: 'cvory-boss-dispatch-v1',
      sessionTimeout: 60000,
      allowAutoTopicCreation: true,
    });
    const producer = kafka.producer({
      createPartitioner: Partitioners.DefaultPartitioner,
      allowAutoTopicCreation: true,
    });
    this.consumer = consumer;
    this.producer = producer;
    consumer.on(consumer.events.CRASH, () => {
      this.restart = true;
    });
    try {
      await producer.connect();
      await consumer.connect();
      await consumer.subscribe({ topic: BOSS_TOPIC, fromBeginning: true });
      await consumer.run({
        eachMessage: async ({ message }) => {
          if (this.stopping || !this.adapter.background) {
            return;
          }
          const raw = message.value?.toString('utf8') ?? '';
          if (
            raw.length > 200 ||
            !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u.test(raw)
          ) {
            return;
          }
          // The message contains only a notice UUID. Its target, revision and eligibility live in PostgreSQL.
          const entry = await this.db.bossNotice.findUnique({
            where: { id: raw },
          });
          if (entry && entry.available_at <= new Date()) {
            await this.dispatch.execute(entry.attempt_id, entry.revision);
          }
        },
      });
      return producer;
    } catch (error) {
      await this.disconnect();
      throw error;
    }
  }

  async tick(now = new Date()): Promise<void> {
    await this.recover(now);
    if (this.stopping || this.adapter.mode === 'off') {
      return;
    }
    if (this.adapter.background) {
      try {
        await this.publish(now);
      } catch {
        this.logger.warn('投递队列暂不可用，未确认通知将保留在主库');
      }
    }
    if (this.adapter.enabled('schedule')) {
      const due = await this.db.bossConnection.findMany({
        where: {
          paused: false,
          revoked_at: null,
          next_run: { lte: now },
          expires_at: { gt: now },
          user: { disabled: false },
        },
        orderBy: { next_run: 'asc' },
        take: 10,
      });
      for (const row of due) {
        if (!this.adapter.enabled('schedule')) {
          return;
        }
        await this.discovery.due(row, now).catch(() => {
          this.logger.warn('本次定时筛选未完成');
        });
      }
    }
  }

  async publish(now = new Date()): Promise<void> {
    const producer = await this.connect();
    const notices = await this.db.bossNotice.findMany({
      where: {
        available_at: { lte: now },
        OR: [
          { sent_at: null },
          { sent_at: { lt: new Date(now.getTime() - 60000) } },
        ],
        attempt: {
          state: 'queued',
          batch: { connection: { paused: false, revoked_at: null } },
        },
      },
      orderBy: { available_at: 'asc' },
      take: 100,
      include: { attempt: { select: { revision: true } } },
    });
    for (const n of notices) {
      if (this.stopping || !this.adapter.background) {
        return;
      }
      if (n.revision !== n.attempt.revision) {
        await this.db.bossNotice.deleteMany({ where: { id: n.id } });
        continue;
      }
      await producer.send({
        topic: BOSS_TOPIC,
        acks: -1,
        messages: [{ key: n.id, value: n.id }],
      });
      await this.db.bossNotice.updateMany({
        where: { id: n.id },
        data: { sent_at: new Date() },
      });
    }
  }

  async recover(now: Date): Promise<void> {
    // Keep cleanup active even when channel traffic is disabled. Cascade only user-approved snapshots.
    await this.db.bossConnection.deleteMany({
      where: { purge_at: { lte: now } },
    });
    await this.db.bossConnection.updateMany({
      where: { sync_until: { lte: now } },
      data: { sync_until: null, sync_token: null, last_error: true },
    });
    const stale = new Date(now.getTime() - 60000);
    await this.db.bossAttempt.updateMany({
      where: { state: 'started', started_at: { lte: stale } },
      data: {
        state: 'unknown',
        reason: '未能确认原调用结果，请核查，系统不会重发',
      },
    });
    await this.db.bossAttempt.updateMany({
      where: {
        state: { in: ['queued', 'checking'] },
        started_at: null,
        OR: [
          { batch: { ends_at: { lte: now } } },
          { batch: { background: false }, created_at: { lte: stale } },
        ],
      },
      data: {
        state: 'skipped',
        reason: '窗口已过或前台操作已中断',
        effect_key: null,
        lease_id: null,
        lease_end: null,
        revision: { increment: 1 },
      },
    });
    const expired = await this.db.bossAttempt.findMany({
      where: {
        state: 'checking',
        lease_end: { lte: now },
        started_at: null,
        batch: { background: true },
      },
      take: 100,
    });
    for (const row of expired) {
      await this.db.$transaction(async (tx) => {
        const renewed = await tx.bossAttempt.updateMany({
          where: {
            id: row.id,
            revision: row.revision,
            state: 'checking',
            lease_end: { lte: now },
            started_at: null,
          },
          data: {
            state: 'queued',
            revision: { increment: 1 },
            lease_id: null,
            lease_end: null,
          },
        });
        if (renewed.count) {
          await tx.bossNotice.create({
            data: {
              attempt_id: row.id,
              revision: row.revision + 1,
              available_at: now,
            },
          });
        }
      });
    }
  }
}
