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
