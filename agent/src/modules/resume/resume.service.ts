import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import {
  greeting,
  hasSourceQuote,
  interview,
  star,
  verifyEvidence,
  verifyGreeting,
  verifyStatement,
} from './candidates.js';

const line = z
  .string()
  .trim()
  .min(1)
  .max(600)
  .regex(/^[^\r\n<>|\u2028\u2029]+$/u)
  .refine((value) => !/[\]\\`*!_~]/.test(value));
export const source = z.string().trim().min(1).max(12000);
export const draft = z.strictObject({
  name: line.max(80),
  role: line.max(120),
  sections: z
    .array(
      z.strictObject({
        heading: z.enum([
          '个人优势',
          '工作经历',
          '项目经历',
          '教育经历',
          '专业技能',
          '实习经历',
          '自我评价',
        ]),
        entries: z
          .array(
            z.strictObject({
              header: z
                .tuple([line, line, line])
                .optional()
                .describe(
                  '公司、项目或学校名称，岗位或专业，日期范围。简单段落省略此字段'
                ),
              bullets: z.array(line).min(1).max(10),
            })
          )
          .min(1)
          .max(10),
      })
    )
    .min(1)
    .max(12),
});
export const outreach = z.strictObject({
  resume: source,
  jd: source,
  candidate: greeting,
});
export const packet = outreach.extend({
  resumeMarkdown: source,
  company: line.max(100),
  role: line.max(120),
  recipient: z.email().max(254).optional(),
});

@Injectable()
export class ResumeService {
  render(input: z.infer<typeof draft>): string {
    const parts = [`# ${input.name}`, `意向岗位：${input.role}`];
    for (const section of input.sections) {
      parts.push('', `## ${section.heading}`);
      for (const entry of section.entries) {
        if (entry.header) {
          parts.push(`### ${entry.header.join(' | ')}`);
        }
        parts.push(...entry.bullets.map((value) => `- ${value}`));
      }
    }
    return source.parse(parts.join('\n'));
  }
  checkStar(resume: string, item: z.infer<typeof star>): void {
    verifyEvidence(resume, item.evidence, item.suggestion);
    for (const fact of [item.situation, item.task, item.action, item.result]) {
      if (fact !== null && !hasSourceQuote(item.evidence, fact)) {
        throw new Error('Unsupported STAR detail');
      }
    }
    verifyStatement(item.evidence, item.suggestion);
    if (item.result === null && !item.followUps.length) {
      throw new Error('Missing STAR follow-up');
    }
  }
  checkGreeting(input: z.infer<typeof outreach>): void {
    const { jd, resume, candidate } = input;
    if (!hasSourceQuote(jd, candidate.requirement)) {
      throw new Error('Unsupported JD requirement');
    }
    if (!hasSourceQuote(resume, candidate.evidence)) {
      throw new Error('Unsupported greeting evidence');
    }
    verifyGreeting(candidate.evidence, jd, candidate.greeting);
  }
  checkInterview(resume: string, item: z.infer<typeof interview>): void {
    const seen = new Set<string>();
    for (const q of item.questions) {
      verifyEvidence(
        resume,
        q.evidence,
        [q.question, q.focus, q.followUp, q.preparation].join(' ')
      );
      if (seen.has(q.question)) {
        throw new Error('Duplicate interview question');
      }
      seen.add(q.question);
    }
  }
  prepare(input: z.infer<typeof packet>): Record<string, unknown> {
    this.checkGreeting(input);
    const { company, role, resumeMarkdown, candidate, recipient } = input;
    const subject = `应聘${company} · ${role}`;
    const body = candidate.greeting;
    return {
      status: 'draft',
      submitted: false,
      company,
      role,
      subject,
      body,
      resumeMarkdown,
      requirement: candidate.requirement,
      evidence: candidate.evidence,
      ...(recipient
        ? {
            recipient,
            mailto: `mailto:${encodeURIComponent(recipient).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
          }
        : {}),
      checklist: [
        '核对岗位、收件方及事实',
        '在简序预览并导出 PDF，核对联系方式',
        '手动添加附件并确认发送',
      ],
    };
  }
}
