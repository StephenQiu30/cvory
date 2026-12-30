const { test } = require('node:test');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { createApp } = require('../dist/main');
const { RenderStats, RenderService } = require('../dist/modules/exports');
const {
  RenderMetrics,
} = require('../dist/modules/exports/render-metrics.service');

test('Kafka delivers anonymous render outcomes to the hourly counters', async (t) => {
  assert.equal(process.env.APP_ENV, 'test');
  assert.match(process.env.KAFKA_BROKERS, /^127\.0\.0\.1:\d+$/);
  const app = await createApp();
  t.after(() => app.close());
  await app.init();
  await verifyDelivery(app);
  const peer = await createApp();
  try {
    await peer.init();
    const deadline = Date.now() + 60000;
    while (true) {
      try {
        peer.get(RenderStats).checkConsumer();
        break;
      } catch (error) {
        if (Date.now() >= deadline) throw error;
        await delay(250);
      }
    }
    await verifyDelivery(peer);
  } finally {
    await peer.close();
  }
  await verifyDelivery(app);
});

async function verifyDelivery(app) {
  const stats = app.get(RenderStats);
  const metrics = app.get(RenderMetrics);
  const before = await stats.current();
  for (const status of [200, 503])
    metrics.record('pdf', status, 10, { running: 1, queued: 0 });
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    const counts = await stats.current();
    if (
      counts.render_success > (before.render_success ?? 0) &&
      counts.render_failed > (before.render_failed ?? 0)
    ) {
      stats.checkConsumer();
      return;
    }
    await delay(250);
  }
  assert.fail('Missing broker or hourly counters');
}

test('unreachable broker does not block a PDF', async (t) => {
  assert.equal(process.env.APP_ENV, 'test');
  const brokers = process.env.KAFKA_BROKERS;
  process.env.KAFKA_BROKERS = '127.0.0.1:1';
  t.after(() => {
    process.env.KAFKA_BROKERS = brokers;
  });
  const app = await createApp();
  t.after(() => app.close());
  await app.init();
  const renderer = app.get(RenderService);
  const file = await renderer.render(
    {
      title: '虚构稿',
      template_id: 'classic-single',
      contract_version: 1,
      content: { basics: { full_name: '示例' }, sections: [] },
    },
    'pdf'
  );
  assert.equal(file.data.subarray(0, 4).toString(), '%PDF');
  assert.throws(() => app.get(RenderStats).checkConsumer());
  assert.deepEqual(renderer.queue, { running: 0, queued: 0 });
});
