// Run manually against disposable services after pnpm build.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { createApp } = require('../dist/main');
const { RenderService } = require('../dist/modules/exports');
const { ResumesService } = require('../dist/modules/resumes');
const { PrismaService } = require('../dist/core');

test('saving during a saturated render queue', async (t) => {
  assert.equal(process.env.APP_ENV, 'test');
  assert.match(new URL(process.env.DATABASE_URL).pathname, /_test$/);
  assert.equal(Number(process.env.PDF_MAX_CONCURRENCY || 2), 2);
  const app = await createApp();
  t.after(() => app.close());
  const db = app.get(PrismaService);
  const render = app.get(RenderService);
  const resumes = app.get(ResumesService);
  const id = randomUUID();
  await db.user.create({
    data: {
      id,
      email: id + '@example.org',
      identity: 'github:' + id,
      created_at: new Date(),
    },
  });
  const draft = {
    title: '虚构稿',
    contract_version: 1,
    template_id: 'classic-single',
    content: {
      basics: { full_name: '示例' },
      sections: [
        {
          id: 'work',
          type: 'work',
          title: '工作经历',
          items: Array.from({ length: 28 }, (_, i) => ({
            id: 'i' + i,
            title: '单位' + i,
            department: '示例部门',
            content_html: '<p>' + '虚构排版测试'.repeat(12) + '</p>',
          })),
        },
      ],
    },
  };
  let saved = await resumes.create(id, draft);
  const saves = async (label) => {
    const times = [];
    for (let i = 0; i < 20; i++) {
      const start = performance.now();
      saved = await resumes.save(id, saved.id, {
        ...draft,
        expected_version: saved.version,
      });
      times.push(performance.now() - start);
    }
    const actual = await resumes.getDetail(id, saved.id);
    assert.equal(actual.version, saved.version);
    assert.deepEqual(actual.content, saved.content);
    t.diagnostic(
      JSON.stringify({
        label,
        count: 20,
        p95_ms: times.sort((a, b) => a - b)[18],
      })
    );
  };
  await saves('baseline');
  const start = performance.now();
  const batch = Promise.allSettled(
    Array.from({ length: 11 }, () =>
      render.render(draft, 'pdf').then((file) => file.data.length)
    )
  );
  const { setTimeout: delay } = require('node:timers/promises');
  while (render.queue.queued < 8 && performance.now() - start < 3000)
    await delay(5);
  const peak = render.queue;
  await saves('loaded');
  const results = await batch;
  t.diagnostic(
    JSON.stringify({
      peak,
      elapsed_ms: performance.now() - start,
      node_peak_rss_kib: process.resourceUsage().maxRSS,
    })
  );
  assert.deepEqual(peak, { running: 2, queued: 8 });
  assert.equal(
    results.filter((r) => r.status === 'fulfilled' && r.value > 0).length,
    10
  );
  assert.equal(
    results.find((r) => r.status === 'rejected').reason.getStatus(),
    503
  );
  assert.deepEqual(render.queue, { running: 0, queued: 0 });
  assert.ok((await render.render(draft, 'pdf')).data.length);
  for (const count of [1, 50]) {
    if (count > 1)
      for (let i = 1; i < count; i++) await resumes.create(id, draft);
    const times = [];
    for (let i = 0; i < 10; i++) {
      const now = performance.now();
      const result = await resumes.listByOwner(id);
      times.push(performance.now() - now);
      assert.equal(result.items.length, count);
      assert.ok(result.items.every((item) => !('content' in item)));
    }
    t.diagnostic(
      JSON.stringify({
        count,
        body_bytes: count * Buffer.byteLength(JSON.stringify(draft.content)),
        median_ms: times.sort((a, b) => a - b)[4],
      })
    );
  }
});
