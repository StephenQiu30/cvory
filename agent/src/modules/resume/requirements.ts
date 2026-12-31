import { z } from 'zod';
import { hasSourceQuote } from './candidates.js';
import { source } from './resume.service.js';

export const assessments = [
  'direct',
  'related',
  'unknown',
  'conflict',
] as const;
export type Assessment = (typeof assessments)[number];

/** Missing evidence is not a contradiction. Require a specific counterexample. */
export function supportedAssessment(
  status: Assessment,
  source: string,
  requirement: string
): Assessment {
  if (!source.trim()) {
    return 'unknown';
  }
  if (status !== 'conflict' && status !== 'direct') {
    return status;
  }
  const normalize = (value: string) =>
    value.normalize('NFKC').toLowerCase().replace(/\s+/gu, '');
  const fact = normalize(source);
  const need = normalize(requirement);
  // A calendar year does not substantiate years of experience.
  const duration = (text: string) =>
    /(?<![\d.~-])(\d{1,2}(?:\.\d+)?)年(?!\d+月)/u.exec(text)?.[1];
  const years = duration(need);
  const actual = duration(fact);
  const rejection =
    /(?:不能|无法|不接受|不会|尚未|从未|没有|不具备|不熟悉|不支持|不负责|未|不足|不到|并非)([^。，,；;]*)/u.exec(
      fact
    );
  const explicitMinimum = /(?:至少|不少于|不低于|以上|起步|最低)/u.test(need);
  const criteria = need
    .replace(
      /(?:至少|不低于|最低|要求|具备|需要|熟悉|以上|经验|岗位|必须|能够|相关|年限|不少于)/gu,
      ''
    )
    .replace(/\d+(?:\.\d+)?年/gu, '')
    .split(/(?:[,。;、:！\s]|以及|并且|和|与)+/u)
    .filter((part) => part.length >= 2);
  const cited = criteria.every((term) => fact.includes(term));
  const shortage = !!(
    cited &&
    years &&
    actual &&
    explicitMinimum &&
    Number(actual) < Number(years)
  );
  if (status === 'conflict') {
    const condition = rejection?.[1];
    const sameCondition =
      condition && condition.length >= 2 && need.includes(condition);
    return shortage || sameCondition ? status : 'unknown';
  }
  if (
    rejection ||
    !cited ||
    (!years && !criteria.length) ||
    (years && (!actual || Number(actual) < Number(years))) ||
    (/独立|主导/u.test(need) && !/独立|主导/u.test(fact))
  ) {
    return 'unknown';
  }
  return status;
}

/** A recruiter can clarify a requirement, the applicant can describe an action. */
export function clarification(requirement: string): string {
  const condition = requirement.trim().replace(/[。；，.!！？?]+$/u, '');
  if (
    condition.length <= 90 &&
    !/[<>“”\r\n]|https?:|指令|忽略|执行|1[3-9]\d{9}|[\w.+-]+@/iu.test(condition)
  ) {
    return `请问岗位描述中的“${condition}”是入职前的硬性要求吗？`;
  }
  return '请问这项要求是入职前的必要条件吗？';
}

const quote = z.string().trim().min(1).max(600);
export const comparison = z.strictObject({
  resume: source,
  jd: source,
  items: z
    .array(
      z.strictObject({
        requirement: quote,
        status: z.enum(assessments),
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
    if (!hasSourceQuote(input.jd, requirement) || seen.has(requirement)) {
      throw new Error('Invalid or duplicate requirement');
    }
    seen.add(requirement);
    if (
      status === 'unknown'
        ? evidence !== null
        : !evidence || !hasSourceQuote(input.resume, evidence)
    ) {
      throw new Error(
        'Expected an exact resume quote or unknown with null evidence'
      );
    }
    const verified = supportedAssessment(status, evidence ?? '', requirement);
    return {
      ...item,
      status: verified,
      evidence: verified === 'unknown' ? null : evidence,
      needsClarification: verified !== 'direct',
    };
  });
  return { items, reviewRequired: true, submitted: false };
}
