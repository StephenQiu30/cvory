const http = require('node:http');
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');

function posting(n) {
  return {
    external_id: 'test-' + n,
    source_version: 'v1',
    company: '虚构云帆',
    team: '示例' + n + '组',
    role: '交易后端开发',
    city: '杭州',
    salary: '25-35K',
    jd: 'Java 消息服务',
    recipient_id: 'target-' + n,
    recipient: '招聘方' + n,
    active: true,
  };
}
function event(input, kind) {
  const {
    account_id,
    attempt_id,
    external_id,
    source_version,
    recipient_id,
    action,
    attachment_id,
    attachment_version,
  } = input;
  return {
    event_id: randomUUID(),
    account_id,
    attempt_id,
    external_id,
    source_version,
    recipient_id,
    action,
    attachment_id,
    attachment_version,
    kind,
    occurred_at: new Date().toISOString(),
  };
}

// Test-only server for the CVory adapter protocol. It never connects to a recruitment website.
async function fixture({ interactive = false } = {}) {
  assert.equal(process.env.APP_ENV, 'test');
  const capabilities = [
    'read',
    'open',
    'request',
    'send',
    'verify',
    'schedule',
    'batch',
  ];
  const f = {
    account: 'test-' + randomUUID(),
    expires: new Date(Date.now() + 3 * 86400000).toISOString(),
    postings: Array.from({ length: 10 }, (_, i) => posting(i + 1)),
    writes: [],
    requests: [],
    inspection: {},
    events: [],
    capabilities,
  };
  const token = randomUUID();
  const accounts = new Map();
  const receipts = new Map();
  const accepted = new Set();
  const server = http.createServer(async (req, res) => {
    if (
      req.headers.authorization !== 'Bearer ' + token ||
      req.headers['x-cvory-mode'] !== 'sandbox' ||
      req.method !== 'POST'
    ) {
      res.writeHead(401).end();
      return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks));
    const action = req.url.split('/').at(-1);
    if (!interactive) f.requests.push({ action, body });
    if (interactive && !accounts.has(body.subject))
      accounts.set(body.subject, 'sandbox-' + randomUUID());
    const account = interactive ? accounts.get(body.subject) : f.account;
    if (interactive && action !== 'binding' && body.account_id !== account) {
      res.writeHead(403).end();
      return;
    }
    const identity = JSON.stringify([
      account,
      body.external_id,
      body.recipient_id,
    ]);
    const key = JSON.stringify([account, body.attempt_id]);
    const answer = (data) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(data));
    };
    if (f.onRequest && (await f.onRequest(action, body, answer, res))) return;
    if (action === 'binding') {
      answer({
        account_id: account,
        subject: body.subject,
        label: '测试求职者',
        capabilities: f.capabilities,
        expires_at: f.expires,
        policy_version: 'fixture-1',
      });
    } else if (action === 'search') {
      answer({ account_id: account, items: f.postings, cursor: '' });
    } else if (action === 'inspect') {
      const item = f.postings.find((p) => p.external_id === body.external_id);
      const file = body.action !== 'open';
      answer({
        account_id: account,
        posting: item,
        action: body.action,
        can_receive: !interactive || accepted.has(identity),
        permitted: true,
        history_clear: true,
        automatic_delivery: false,
        greeting: file ? 'none' : 'custom',
        attachment_id: file
          ? interactive
            ? 'demo-' + body.snapshot_digest.slice(0, 12)
            : 'file-A'
          : '',
        attachment_version: file ? 'v1' : '',
        attachment_name: file ? '虚构简历.pdf' : '',
        snapshot_digest: body.snapshot_digest,
        fee_fen: 0,
        expires_at: f.expires,
        ...f.inspection,
      });
    } else if (action === 'act') {
      if (interactive && receipts.has(key)) {
        answer(receipts.get(key));
        return;
      }
      if (interactive && body.action === 'send' && !accepted.has(identity)) {
        res.writeHead(403).end();
        return;
      }
      if (!interactive) f.writes.push(body);
      if (f.onWrite && (await f.onWrite(body, answer, res))) return;
      const receipt = event(
        body,
        { open: 'opened', request: 'requested', send: 'sent' }[body.action]
      );
      const events = [receipt];
      if (interactive && body.action === 'request') {
        accepted.add(identity);
        events.push(event(body, 'accepted'));
      }
      const result = {
        account_id: account,
        attempt_id: body.attempt_id,
        events,
      };
      if (interactive) receipts.set(key, result);
      else f.events = events;
      answer(result);
    } else if (action === 'verify') {
      answer(
        receipts.get(key) ?? {
          account_id: account,
          attempt_id: body.attempt_id,
          events: interactive ? [] : f.events,
        }
      );
    } else res.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const env = {
    CAREER_RETENTION_DAYS: '30',
    BOSS_ADAPTER_URL: 'http://127.0.0.1:' + server.address().port,
    BOSS_CHANNEL_MODE: 'sandbox',
    BOSS_CHANNEL_SCOPES: capabilities.join(','),
    BOSS_ADAPTER_TOKEN: token,
  };
  const old = Object.fromEntries(
    Object.keys(env).map((k) => [k, process.env[k]])
  );
  Object.assign(process.env, env);
  f.close = async () => {
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  };
  return f;
}
module.exports = { fixture, posting, event };
