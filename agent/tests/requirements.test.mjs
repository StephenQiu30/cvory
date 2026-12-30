import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
test('MCP distinguishes adjacent experience from missing and fabricated evidence', async (t) => {
  const client = new Client({ name: 'test', version: '1' });
  t.after(() => client.close());
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ['dist/mcp.js'],
    })
  );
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
