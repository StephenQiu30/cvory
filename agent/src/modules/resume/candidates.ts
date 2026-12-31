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
/** Check literal provenance. Semantic accuracy still needs human review. */
export function verifyEvidence(
  resume: string,
  evidence: string,
  claim: string
): void {
  const numbers = new Set(evidence.match(/\d+(?:\.\d+)?%?/g));
  if (
    !resume.includes(evidence) ||
    claim.match(/\d+(?:\.\d+)?%?/g)?.some((value) => !numbers.has(value))
  ) {
    throw new Error('Unsupported resume claim');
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
