const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Kafka } = require('kafkajs');
const {
  RenderMetrics,
} = require('../dist/modules/exports/render-metrics.service');

test('render telemetry is enabled by default, bounded and emits only aggregate fields', async (t) => {
  const original = process.env.KAFKA_BROKERS;
  t.after(() => {
    if (original === undefined) delete process.env.KAFKA_BROKERS;
    else process.env.KAFKA_BROKERS = original;
  });
  const send = t.mock.fn(async () => []);
  const disconnect = t.mock.fn(async () => {});
  const producer = t.mock.method(Kafka.prototype, 'producer', () => ({
    connect: async () => {},
    send,
    disconnect,
  }));
  delete process.env.KAFKA_BROKERS;
  const metrics = new RenderMetrics();
  assert.equal(producer.mock.callCount(), 1);
  assert.equal(
    producer.mock.calls[0].arguments[0].allowAutoTopicCreation,
    true
  );
  for (let i = 0; i < 40; i++)
    metrics.record('pdf', 503, 4.6, {
      running: 2,
      queued: 8,
      title: '不可传输',
    });
  await metrics.onModuleDestroy();
  assert.equal(send.mock.callCount(), 32);
  assert.equal(disconnect.mock.callCount(), 1);
  const { topic, messages } = send.mock.calls[0].arguments[0];
  assert.equal(topic, 'cvory.render.metrics');
  assert.deepEqual(JSON.parse(messages[0].value), {
    format: 'pdf',
    status: 503,
    duration_ms: 5,
    running: 2,
    queued: 8,
  });
});

test('Kafka schedules a retry only while requests are pending', (t) => {
  const RequestQueue = require('kafkajs/src/network/requestQueue');
  const queue = new RequestQueue({});
  const timer = t.mock.method(global, 'setTimeout', () => ({}));
  queue.scheduleCheckPendingRequests();
  assert.equal(timer.mock.callCount(), 0);
  queue.pending.push({});
  queue.scheduleCheckPendingRequests();
  queue.scheduleCheckPendingRequests();
  assert.equal(timer.mock.callCount(), 1);
  assert.ok(timer.mock.calls[0].arguments[1] > 0);
});

test('cold topic metadata is retried before entering the outage backoff', async (t) => {
  const { KafkaJSProtocolError } = require('kafkajs');
  const {
    RenderStats,
  } = require('../dist/modules/exports/render-stats.service');
  let attempts = 0;
  const run = t.mock.fn(async () => {});
  t.mock.method(Kafka.prototype, 'consumer', () => ({
    events: {},
    on() {},
    async connect() {},
    async disconnect() {},
    async subscribe() {
      if (++attempts === 1)
        throw new KafkaJSProtocolError({
          type: 'UNKNOWN_TOPIC_OR_PARTITION',
          message: 'Topic metadata pending',
          retriable: true,
        });
    },
    run,
  }));
  const stats = new RenderStats({});
  t.after(() => stats.onModuleDestroy());
  stats.onModuleInit();
  await stats.starting;
  assert.equal(attempts, 2);
  assert.equal(run.mock.callCount(), 1);
});
