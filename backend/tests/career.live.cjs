// Explicit opt-in. Only fictional applicants on a loopback test stack with a free Ollama endpoint.
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { test } = require('node:test');
const host = 'http://127.0.0.1';
const port = Number(process.env.BACKEND_PORT ?? 3001);
const base = host + ':' + port + '/api';
const examples = {
  rewrite: ['负责每周汇总门店报表，核对异常。', '岗位要求为独立搭建数据看板'],
  greeting: ['每周核对门店周报。', '应聘门店运营，岗位要求是整理报表。'],
  match: ['按周整理门店报表。', '独立建设数据看板。'],
  evidence: ['三月开始汇总门店报表。', '旧版记载四月开始负责周报。'],
  direction: ['希望转向数据分析', '每天只有半小时'],
  interview: ['', '下周面试门店运营，岗位需要复盘库存差异。'],
  followup: ['', '上周与招聘方约好本周确认面试时间。'],
  offer: [
    '希望通勤短',
    '第一份书面固定月薪已确认，第二份口头承诺浮动奖金，底薪未知。',
  ],
};
test(
  'backend → Fastify → worker → Pi → Ollama',
  { timeout: 600000 },
  async () => {
    assert.equal(process.env.APP_ENV, 'test');
    assert.ok(Number.isInteger(port) && port > 0 && port < 65536);
    let token;
    async function call(path, method = 'GET', body, expected = 200) {
      const response = await fetch(base + path, {
        method,
        redirect: 'error',
        signal: AbortSignal.timeout(12000),
        headers: {
          ...(token ? { authorization: 'Bearer ' + token } : {}),
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(
        response.status,
        expected,
        method + ' ' + path + ' returned ' + response.status
      );
      if (expected !== 204) return response.json();
    }
    const session = await call('/auth/password/register', 'POST', {
      email: randomUUID() + '@example.org',
      password: 'fictional-' + randomUUID(),
    });
    token = session.access_token;
    const failures = [];
    try {
      const cases = [
        ...Object.entries(examples),
        [
          'rewrite',
          [
            '协助团队整理三家门店的库存记录，未参与系统开发。',
            '',
            /协助团队.*三家.*未参与系统开发/,
          ],
        ],
        [
          'rewrite',
          [
            '负责使用 Python 编写数据清洗脚本，每周清洗 2 万条订单数据。',
            '',
            /Python.*每周清洗\s*2\s*万条订单数据/,
          ],
        ],
        [
          'rewrite',
          [
            '我负责设计并开发了审批模块，缩短平均审批时间 20%。',
            '',
            /设计并开发.*缩短平均审批时间\s*20%/,
          ],
        ],
      ];
      for (const [capability, [source, context, preserved]] of cases) {
        const grant = await call('/agent/consents', 'POST', {
          capability,
          source,
          context,
        });
        assert.ok(
          [host + ':11434', 'http://host.docker.internal:11434'].includes(
            grant.policy.recipient
          )
        );
        assert.equal(grant.policy.model, 'qwen3:1.7b');
        if (capability === 'rewrite') assert.equal(grant.input.context, '');
        assert.equal(grant.policy.max_cost_micros, 0);
        const id = grant.consent_id;
        const url = '/agent/runs/' + id;
        try {
          const submit = {
            consent_id: id,
            input: grant.input,
            confirmed: true,
          };
          const created = await call('/agent/runs', 'POST', submit, 202);
          assert.equal(created.run_id, id);
          const duplicate = await call('/agent/runs', 'POST', submit, 202);
          assert.equal(duplicate.run_id, id);
          let result = created;
          const start = Date.now();
          while (
            ['queued', 'running'].includes(result.status) &&
            Date.now() - start < 130000
          ) {
            await delay(500);
            result = await call(url);
          }
          console.log(
            capability,
            result.status,
            result.error_code ?? '',
            Date.now() - start + 'ms'
          );
          if (result.status !== 'succeeded')
            failures.push([capability, result.status, result.error_code]);
          else {
            for (const field of ['suggestion', 'summary', 'question'])
              assert.ok(result.candidate[field].trim());
            if (preserved) assert.match(result.candidate.suggestion, preserved);
            else if (capability === 'rewrite')
              assert.doesNotMatch(
                result.candidate.suggestion,
                /\d|看板|独立搭建/
              );
            if (process.env.CAREER_SHOW_FIXTURES === 'true')
              console.log(result.candidate);
          }
        } finally {
          await call(url, 'DELETE', undefined, 204);
          await call(url, 'GET', undefined, 410);
        }
      }
      assert.deepEqual(failures, []);
      if (process.env.FRONTEND_INTERNAL_URL) {
        const browser = await require('playwright').chromium.launch();
        try {
          for (const width of [1280, 390]) {
            const options = {
              browser,
              origin: process.env.FRONTEND_INTERNAL_URL,
              base,
              session,
              width,
              model: true,
            };
            await require('./career-browser.cjs')(options);
            await require('./assistant-browser.cjs')(options);
          }
        } finally {
          await browser.close();
        }
      }
    } finally {
      await call('/auth/logout', 'POST', {
        refresh_token: session.refresh_token,
      });
    }
  }
);
