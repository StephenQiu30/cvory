import { comparison, checkRequirements } from './modules/resume/index.js';
import { NestFactory } from '@nestjs/core';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import {
  ResumeModule,
  ResumeService,
  draft,
  outreach,
  packet,
  source,
  star,
  interview,
} from './modules/resume/index.js';

const app = await NestFactory.createApplicationContext(ResumeModule, {
  logger: false,
});
const service = app.get(ResumeService);
const server = new McpServer({ name: 'cvory', version: '0.1.0' });
const annotations = {
  readOnlyHint: true,
  openWorldHint: false,
  destructiveHint: false,
  idempotentHint: true,
};

function result(data: Record<string, unknown>): CallToolResult {
  return {
    content: [{ type: 'text', text: JSON.stringify(data) }],
    structuredContent: data,
  };
}
server.registerTool(
  'render_resume',
  {
    description:
      '把已核对的简历条目生成简序 Markdown。仅纯文本，不填联系方式。',
    inputSchema: draft,
    annotations,
  },
  (input) => result({ markdown: service.render(input) })
);
server.registerTool(
  'check_star',
  {
    description:
      '核对 STAR 引用与数字。情境、任务、行动和结果均从证据中原文摘录，保留分工及否定。缺结果必须给出追问。',
    inputSchema: z.strictObject({ resume: source, candidate: star }),
    annotations,
  },
  ({ resume, candidate }) => {
    service.checkStar(resume, candidate);
    return result({ candidate, reviewRequired: true });
  }
);
server.registerTool(
  'check_greeting',
  {
    description: '核对招聘招呼语的 JD 引用和经历来源。',
    inputSchema: outreach,
    annotations,
  },
  (input) => {
    service.checkGreeting(input);
    return result({ candidate: input.candidate, reviewRequired: true });
  }
);
server.registerTool(
  'check_interview',
  {
    description: '核对面试题引用并拒绝重复问题。',
    inputSchema: z.strictObject({ resume: source, candidate: interview }),
    annotations,
  },
  ({ resume, candidate }) => {
    service.checkInterview(resume, candidate);
    return result({ candidate, reviewRequired: true });
  }
);
server.registerTool(
  'prepare_application',
  {
    description:
      '生成单岗投递草稿。可选收件地址仅用于生成 mailto 链接，不发送、不附加文件。',
    inputSchema: packet,
    annotations,
  },
  (input) => result(service.prepare(input))
);
server.registerTool(
  'compare_requirements',
  {
    description:
      '逐条核对岗位要求和简历原句。direct 为直接证据，related 为相邻经验，conflict 为明确冲突，缺依据用 unknown 和 null。匹配判断须本人确认。',
    inputSchema: comparison,
    annotations,
  },
  (input) => result(checkRequirements(input))
);
server.server.onclose = () => {
  void app.close();
};
await server.connect(new StdioServerTransport());
