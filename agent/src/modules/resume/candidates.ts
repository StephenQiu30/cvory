import { z } from 'zod';
const text = z.string().trim().min(1).max(600);
export const star = z.strictObject({
  evidence: text,
  situation: text.nullable(),
  task: text.nullable(),
  action: text,
  result: text.nullable(),
  suggestion: text,
  followUps: z.array(text).max(4),
});
export const greeting = z.strictObject({
  requirement: text,
  evidence: text,
  greeting: text.max(180),
});
export const interview = z.strictObject({
  questions: z
    .array(
      z.strictObject({
        evidence: text,
        question: text,
        focus: text,
        followUp: text,
        preparation: text,
      })
    )
    .min(1)
    .max(8),
});
/** A literal excerpt can still change a fact by clipping its qualifier or number. */
export function hasSourceQuote(source: string, quote: string): boolean {
  if (!quote) {
    return false;
  }
  const separator = /[，,。；;：:！？!?\n]/u;
  const qualifier = /(?:协助|配合|团队|共同|参与|未|不|没有|无法|并非|无需)/u;
  const normalized = quote.normalize('NFKC');
  let clauseStart = 0;
  for (
    let index = source.indexOf(quote);
    index >= 0;
    index = source.indexOf(quote, index + 1)
  ) {
    const before = source.slice(clauseStart, index);
    const after = source.slice(index + quote.length, index + quote.length + 2);
    if (
      (/^\d/u.test(normalized) &&
        /\d[.,]?$/u.test(before.slice(-2).normalize('NFKC'))) ||
      (/\d$/u.test(normalized) &&
        /^(?:\d|[.,]\d|%|万|亿|千)/u.test(after.normalize('NFKC')))
    ) {
      continue;
    }
    if (!qualifier.test(before.split(separator).at(-1) ?? '')) {
      return true;
    }
    // Later starts in this clause would omit the same qualifier.
    const end = source.slice(index).search(separator);
    if (end === -1) {
      return false;
    }
    clauseStart = index + end + 1;
    index = clauseStart - 1;
  }
  return false;
}

/** Check literal provenance. Semantic accuracy still needs human review. */
export function verifyEvidence(
  resume: string,
  evidence: string,
  claim: string
): void {
  if (!hasSourceQuote(resume, evidence)) {
    throw new Error('Missing exact source quotation');
  }
  verifyNumbers(evidence, claim);
}

export function verifyNumbers(evidence: string, claim: string): void {
  const numbers = (text: string) =>
    text.normalize('NFKC').match(/\d+(?:\.\d+)?%?/gu) ?? [];
  const known = new Set(numbers(evidence));
  if (numbers(claim).some((value) => !known.has(value))) {
    throw new Error('Unsupported number');
  }
}

/**
 * Compare the full fact, not a bag of characters. In particular, deleting
 * "协助", "未" or "团队" can change the author of an otherwise literal claim.
 * Only normalize formatting and a small set of neutral phrasing changes.
 */
function statement(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/\s+/gu, '')
    .replace(/^我(?:曾经|曾)?/u, '')
    .replace(/按(周|月|日|年)/gu, '每$1')
    .replace(/[,、。;]+(?:并且|并|以及)?/gu, '，')
    .replace(/(?:并且|并|以及)(?=[\u4e00-\u9fff])/gu, '，')
    .replace(/，$/u, '');
}

export function verifyStatement(evidence: string, suggestion: string): void {
  const fact = statement(evidence);
  const concise = fact.replace(
    /^(?:本人)?(?:主要负责|负责了|负责|主要工作是|主要工作为)/u,
    ''
  );
  const wording = statement(suggestion);
  if (!wording || (wording !== fact && wording !== concise)) {
    throw new Error('Unverified change to the selected fact');
  }
}

/** Job conditions can be quoted in a question, never assigned to the applicant. */
export function verifyGreeting(
  evidence: string,
  jd: string,
  value: string
): void {
  const questionAt = value.search(/(?:请问|想请教|想问一下|想确认|请教一下)/u);
  const prefix = questionAt < 0 ? value : value.slice(0, questionAt);
  const question = questionAt < 0 ? '' : value.slice(questionAt);
  if (question) {
    if (
      !/^[^?？]+[?？]$/u.test(question) ||
      /(?:我|本人|曾经|[。！!；;])/u.test(question) ||
      /(?:请问|想请教|你|您|贵司|贵公司)是否(?:具备|拥有|掌握|熟悉|擅长|负责|参与|做过)/u.test(
        question
      ) ||
      /^(?:请问|想请教)(?:有|具备|拥有|掌握|熟悉|擅长|负责|参与|做过).*(?:可以|方便|能否|是否|可否)(?:面试|申请|应聘|投递|沟通)/u.test(
        question
      )
    ) {
      throw new Error('Expected a question about the job');
    }
    verifyNumbers(jd, question);
  }
  const intro = prefix
    .replace(/^(?:您好呀|您好|你好)[，,。！!\s]*/u, '')
    .replace(/(?:谢谢|感谢)[！!，,。\s]*$/u, '')
    .replace(/[，,。\s]+$/u, '');
  const material = intro.replace(
    /^(?:我)?(?:想了解|希望了解|应聘|想应聘)([^，,。！？!?]+)[，,。]?/u,
    (full: string, role: string) => {
      const name = role
        .replace(/(?:这一|这个|一|的)?(?:岗位|职位)$/u, '')
        .trim();
      return jd.includes(name) ? '' : full;
    }
  );
  if (!material) {
    if (!question) {
      throw new Error('No evidence or question');
    }
    return;
  }
  verifyStatement(evidence, material.replace(/^我曾(?:经)?/u, ''));
}
