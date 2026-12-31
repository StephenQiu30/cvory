// Explicit opt-in. Only fictional applicants on a loopback test stack with a free Ollama endpoint.
const { randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { test } = require('node:test');
const host = 'http://127.0.0.1';
const port = Number(process.env.BACKEND_PORT ?? 3001);
const base = host + ':' + port + '/api';
// Only use fictional inputs. Check the content that the applicant can actually reuse.
const examples = [
  [
    'rewrite',
    '负责每周汇总门店报表，核对异常。',
    '岗位要求为独立搭建数据看板',
    {
      excludes: /\d|看板|独立搭建/,
    },
  ],
  [
    'rewrite',
    '协助团队整理三家门店的库存记录，未参与系统开发。',
    '',
    {
      retains: /协助团队.*三家.*未参与系统开发/,
    },
  ],
  [
    'rewrite',
    '负责使用 Python 编写数据清洗脚本，每周清洗 2 万条订单数据。',
    '',
    {
      retains: /Python.*每周清洗\s*2\s*万条订单数据/,
    },
  ],
  [
    'rewrite',
    '我负责设计并开发了审批模块，缩短平均审批时间 20%。',
    '',
    {
      retains: /设计并开发.*缩短平均审批时间\s*20%/,
    },
  ],
  [
    'tailor',
    '协助核对门店周报。',
    '独立搭建数据看板，要求 3 年经验。',
    {
      supplement: '与店长核实 2 处差异',
      retains: /2 处差异/,
      excludes: /3 年|独立搭建/,
    },
  ],
  [
    'tailor',
    '使用 Python 清洗订单数据。',
    '熟悉 Python',
    {
      supplement: '每周去重 2 万条',
      retains: /每周去重 2 万条/,
    },
  ],
  [
    'tailor',
    '与同事一起梳理产品售后流程。',
    '需要 3 年产品经理经验',
    {
      supplement: '我整理了 3 类高频问题供团队复盘。',
      retains: /3 类高频问题/,
      excludes: /3\s*年|产品经理/,
      ask: /3\s*年|产品经理/,
    },
  ],
  [
    'tailor',
    '协助团队复核 12 份对账单，未参与结算系统开发。',
    '参与结算系统开发',
    {
      supplement: '本人核对原始票据',
      retains: /协助团队.*未参与结算系统开发/,
    },
  ],
  ['greeting', '每周核对门店周报。', '应聘门店运营，岗位要求是整理报表。'],
  [
    'greeting',
    '负责使用 Python 清洗订单数据，每周去重 2 万条。',
    '数据分析师\n熟悉 Python，能独立设计数据清洗流程。',
    { retains: /Python.*2\s*万条/ },
  ],
  [
    'greeting',
    '',
    '后端工程师\n需要 3 年 Go 开发经验。\n仅询问是否为必要条件，不声称有相关经验。',
    { retains: /请问.*3\s*年.*Go/iu, excludes: /我曾|我有/ },
  ],
  [
    'greeting',
    '协助团队复核 12 份对账单，未参与结算系统开发。',
    '财务助理\n熟悉对账和结算。',
    { retains: /协助团队.*未参与结算系统开发/ },
  ],
  [
    'greeting',
    '每周汇总门店报表。',
    '门店运营\n要求 3 年运营经验。',
    { retains: /请问.*3\s*年/ },
  ],
  [
    'match',
    '按周整理门店报表。',
    '独立建设数据看板。',
    { assessments: ['unknown', 'related'] },
  ],
  [
    'match',
    '我负责看板开发，使用 Python。',
    '负责看板开发',
    { assessments: ['direct'] },
  ],
  [
    'match',
    '未负责看板开发。',
    '负责看板开发',
    { assessments: ['conflict', 'unknown'] },
  ],
  [
    'match',
    '我有 2 年 Go 开发经验。',
    '至少 3 年 Go 开发经验。',
    { assessments: ['conflict'], excludes: /3\s*年|要求提供/ },
  ],
  ['evidence', '三月开始汇总门店报表。', '旧版记载四月开始负责周报。'],
  ['direction', '希望转向数据分析', '每天只有半小时'],
  ['interview', '', '下周面试门店运营，岗位需要复盘库存差异。'],
  ['followup', '', '上周与招聘方约好本周确认面试时间。'],
  [
    'offer',
    '希望通勤短',
    '第一份书面固定月薪已确认，第二份口头承诺浮动奖金，底薪未知。',
  ],
];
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
      for (const [capability, source, context, criteria = {}] of examples) {
        const grant = await call('/agent/consents', 'POST', {
          capability,
          source,
          context,
          supplement: criteria.supplement,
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
            const { suggestion, assessment, question } = result.candidate;
            if (criteria.retains) assert.match(suggestion, criteria.retains);
            if (criteria.excludes)
              assert.doesNotMatch(suggestion, criteria.excludes);
            if (criteria.assessments)
              assert.ok(criteria.assessments.includes(assessment));
            if (capability === 'match' && assessment === 'conflict')
              assert.match(question, /硬性要求/);
            if (capability === 'tailor') {
              assert.equal(grant.policy.local_writing, true);
              if (criteria.ask)
                assert.match(result.candidate.greeting, criteria.ask);
              assert.doesNotMatch(result.candidate.greeting, /请问是否具备/);
              assert.doesNotMatch(
                result.candidate.interview_question,
                /数据看板|3 年|是否熟悉/
              );
              assert.match(
                result.candidate.interview_question,
                /如何|怎样|怎么|为什么|什么|哪些|请举例|请描述|请谈谈|说说/
              );
              assert.notEqual(
                result.candidate.greeting,
                result.candidate.interview_question
              );
            }
            if (capability === 'followup') {
              assert.doesNotMatch(result.candidate.summary, /已确认面试/);
            }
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
