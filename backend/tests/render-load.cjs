// Run manually against disposable services after pnpm build.
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { createApp } = require('../dist/main');
const { RenderService } = require('../dist/modules/exports');
const { ResumesService } = require('../dist/modules/resumes');
const { AuthService } = require('../dist/modules/auth');

test('saving during a saturated render queue', async (t) => {
  assert.equal(process.env.APP_ENV, 'test');
  assert.match(new URL(process.env.DATABASE_URL).pathname, /_test$/);
  assert.equal(Number(process.env.PDF_MAX_CONCURRENCY || 2), 2);
  const cgroupPeak = '/sys/fs/cgroup/memory.peak';
  const app = await createApp();
  t.after(() => app.close());
  await app.listen(0, '127.0.0.1');
  const base = (await app.getUrl()) + '/api';
  const render = app.get(RenderService);
  const resumes = app.get(ResumesService);
  const session = await app
    .get(AuthService)
    .registerPassword(
      { email: randomUUID() + '@example.org', password: randomUUID() },
      '127.0.0.1'
    );
  const id = session.user.id;
  const headers = {
    'content-type': 'application/json',
    authorization: 'Bearer ' + session.access_token,
  };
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
  const url = base + '/resumes/' + saved.id;
  const download = async () => {
    const response = await fetch(base + '/export/pdf', {
      method: 'POST',
      headers,
      body: JSON.stringify(draft),
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    if (response.status === 200)
      assert.equal(bytes.subarray(0, 4).toString(), '%PDF');
    return response.status;
  };
  const saves = async (label) => {
    const times = [];
    for (let i = 0; i < 20; i++) {
      const start = performance.now();
      const response = await fetch(url, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ ...draft, expected_version: saved.version }),
      });
      assert.equal(response.status, 200);
      saved = await response.json();
      times.push(performance.now() - start);
    }
    const actual = await (await fetch(url, { headers })).json();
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
  const batch = Promise.all(Array.from({ length: 11 }, download));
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
      cgroup_peak_bytes: existsSync(cgroupPeak)
        ? Number(readFileSync(cgroupPeak, 'utf8'))
        : null,
      node_peak_rss_kib: process.resourceUsage().maxRSS,
    })
  );
  assert.deepEqual(peak, { running: 2, queued: 8 });
  assert.equal(results.filter((status) => status === 200).length, 10);
  assert.equal(results.filter((status) => status === 503).length, 1);
  assert.deepEqual(render.queue, { running: 0, queued: 0 });
  assert.equal(await download(), 200);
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
        median_ms: (times.sort((a, b) => a - b)[4] + times[5]) / 2,
      })
    );
  }
});
