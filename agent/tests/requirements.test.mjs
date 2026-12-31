import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
async function connect(t) {
  const client = new Client({ name: 'test', version: '1' });
  t.after(() => client.close());
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['dist/mcp.js'],
    })
  );
  return client;
}

test('MCP distinguishes adjacent experience from missing and fabricated evidence', async (t) => {
  const client = await connect(t);
  const compare = (items) =>
    client.callTool({
      name: 'compare_requirements',
      arguments: { resume: '核对周报', jd: '独立开发看板，熟悉报表', items },
    });
  const adjacent = {
    requirement: '熟悉报表',
    status: 'related',
    evidence: '核对周报',
  };
  const missing = {
    requirement: '独立开发看板',
    status: 'unknown',
    evidence: null,
  };
  const result = await compare([adjacent, missing]);
  assert.equal(result.structuredContent.submitted, false);
  assert.ok(
    result.structuredContent.items.every((item) => item.needsClarification)
  );
  for (const items of [
    [adjacent, adjacent],
    [{ ...adjacent, evidence: '开发看板' }],
    [{ ...missing, status: 'direct' }],
    [{ ...missing, requirement: '精通 Go' }],
  ]) {
    assert.equal((await compare(items)).isError, true);
  }
});

test('MCP checks every STAR fact, including role, negation, and whole numbers', async (t) => {
  const client = await connect(t);
  const resume =
    '盘点期间，协助核对门店周报，团队核实 12.5% 的差异。未参与系统开发';
  const candidate = {
    evidence: resume,
    situation: '盘点期间',
    task: null,
    action: '协助核对门店周报',
    result: '团队核实 12.5% 的差异',
    suggestion: resume,
    followUps: [],
  };
  const check = (changes) =>
    client.callTool({
      name: 'check_star',
      arguments: { resume, candidate: { ...candidate, ...changes } },
    });
  assert.equal((await check({})).structuredContent.reviewRequired, true);
  for (const changes of [
    { situation: '全国上线期间' },
    { action: '核对门店周报' },
    { action: '参与系统开发' },
    { task: '负责全国预算' },
    { result: '搭建数据平台' },
    { result: '团队核实 12' },
    { result: '团队核实 12.5' },
    { result: null },
    { evidence: '核对门店周报', suggestion: '核对门店周报' },
  ]) {
    assert.equal((await check(changes)).isError, true);
  }
  assert.ok(
    (await check({ result: null, followUps: ['具体结果由谁确认？'] }))
      .structuredContent
  );
});

test('MCP refuses clipped quotes in comparisons and outreach, and only prepares a draft', async (t) => {
  const client = await connect(t);
  const resume = '协助核对周报。未负责看板开发。13 年工作经历。';
  const jd = '运营岗要求 3 年经验。';
  const candidate = {
    evidence: '协助核对周报',
    requirement: '要求 3 年经验',
    greeting: '您好，我曾协助核对周报。请问 3 年经验是必要条件吗？',
  };
  const outreach = { resume, jd, candidate };
  const check = (name, input) => client.callTool({ name, arguments: input });
  const prepared = {
    ...outreach,
    resumeMarkdown: resume,
    company: '示例公司',
    role: '门店运营',
  };
  const response = await check('prepare_application', prepared);
  assert.equal(response.structuredContent.status, 'draft');
  assert.equal(response.structuredContent.submitted, false);
  assert.equal(response.structuredContent.body, candidate.greeting);
  assert.ok((await check('check_greeting', outreach)).structuredContent);
  for (const evidence of ['核对周报', '负责看板开发', '3 年工作经历']) {
    assert.equal(
      (
        await check('compare_requirements', {
          resume,
          jd,
          items: [
            { requirement: candidate.requirement, status: 'related', evidence },
          ],
        })
      ).isError,
      true
    );
    for (const [name, payload] of [
      ['check_greeting', outreach],
      ['prepare_application', prepared],
    ]) {
      assert.equal(
        (
          await check(name, {
            ...payload,
            candidate: {
              ...candidate,
              evidence,
              greeting: '您好，我曾' + evidence + '。',
            },
          })
        ).isError,
        true
      );
    }
  }
  assert.equal(
    (
      await check('check_greeting', {
        ...outreach,
        jd: '运营岗不要求 3 年经验。',
      })
    ).isError,
    true
  );
});
