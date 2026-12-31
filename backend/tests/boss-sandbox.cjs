// Interactive demo on a disposable loopback stack. This code is never imported by the application.
const assert = require('node:assert/strict');
const { fixture, posting } = require('./boss-adapter.cjs');

async function start() {
  assert.equal(process.env.APP_ENV, 'test');
  assert.match(
    process.env.DATABASE_URL,
    /^postgresql:\/\/postgres@127\.0\.0\.1:\d+\/cvory_test$/
  );
  assert.match(process.env.KAFKA_BROKERS, /^127\.0\.0\.1:\d+$/);
  assert.match(process.env.FRONTEND_ORIGIN, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert.equal(process.env.BOSS_CHANNEL_MODE, 'off');
  const f = await fixture({ interactive: true });
  const { sample } =
    await import('../../frontend/src/lib/storage/job-sample.mjs');
  const jobs = new Map();
  for (const line of sample.split('\n').slice(1)) {
    const [external_id, company, team, role, city, salary, jd] =
      line.split('\t');
    jobs.set(external_id, {
      ...posting(external_id),
      external_id,
      company,
      team,
      role,
      city,
      salary,
      jd,
    });
  }
  f.postings = [...jobs.values()];
  const { createApp } = require('../dist/main');
  const app = await createApp();
  let stopping = false;
  async function close() {
    if (stopping) return;
    stopping = true;
    try {
      await app.close();
    } finally {
      await f.close();
    }
  }
  process.once('SIGINT', close);
  process.once('SIGTERM', close);
  try {
    await app.listen(Number(process.env.BACKEND_PORT), '127.0.0.1');
  } catch (e) {
    await close();
    throw e;
  }
}
start().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
