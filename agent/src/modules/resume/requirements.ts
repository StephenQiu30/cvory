import { z } from 'zod';
import { source } from './resume.service.js';

const quote = z.string().trim().min(1).max(600);
export const comparison = z.strictObject({
  resume: source,
  jd: source,
  items: z
    .array(
      z.strictObject({
        requirement: quote,
        status: z.enum(['direct', 'related', 'unknown', 'conflict']),
        evidence: quote.nullable(),
      })
    )
    .min(1)
    .max(20),
});

/** Preserve the distinction between a source citation and an assessment. */
export function checkRequirements(
  input: z.infer<typeof comparison>
): Record<string, unknown> {
  const seen = new Set<string>();
  const items = input.items.map((item) => {
    const { requirement, evidence, status } = item;
    if (!input.jd.includes(requirement) || seen.has(requirement)) {
      throw new Error('Invalid or duplicate requirement');
    }
    seen.add(requirement);
    if (
      status === 'unknown'
        ? evidence !== null
        : !evidence || !input.resume.includes(evidence)
    ) {
      throw new Error(
        'Expected an exact resume quote or unknown with null evidence'
      );
    }
    return { ...item, needsClarification: status !== 'direct' };
  });
  return { items, reviewRequired: true, submitted: false };
}
