// Pure rules shared by the browser preview and the channel worker. No I/O.
export const MATCH_VERSION = 1;
export const emptyFilters = {
  roles: '',
  skills: '',
  cities: '',
  minimum: '',
  exclude: '',
  blocked: '',
  prefer: '',
};
export type JobFilters = typeof emptyFilters;
export interface Listing {
  role: string;
  company: string;
  team: string;
  city: string;
  salary: string;
  jd: string;
}
export type Group = 'priority' | 'check' | 'excluded';
export interface Verdict {
  group: Group;
  reasons: string[];
  score: number;
  version: number;
}
export function normalize(text: string): string {
  return text.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu, ' ');
}
export function terms(input: string): string[] {
  const unique = new Map<string, string>();
  for (const part of input.split(/[,，、;\n；|]+/u)) {
    const term = part.trim();
    if (term) {
      unique.set(normalize(term), term);
    }
  }
  return [...unique.values()];
}

/** Only fields explicitly displayed to the applicant as search terms. */
export function publicQuery(rules: JobFilters): string {
  return [rules.roles, rules.skills, rules.cities].flatMap(terms).join(' ');
}

export function threshold(input: string): number | undefined {
  const value = normalize(input);
  if (!value) {
    return 0;
  }
  const match = /^(\d{1,6}(?:\.\d{1,3})?)\s*k?$/u.exec(value);
  return match && Number(match[1]) > 0
    ? Math.round(Number(match[1]) * 1000)
    : undefined;
}

interface Salary {
  min: number;
  max: number;
  months?: number;
}
/** Only compare labelled monthly CNY amounts. Never infer net pay or annual bonuses. */
export function monthlySalary(raw: string): Salary | undefined {
  const normalized = normalize(raw);
  // Only strip thousands separators. Ambiguous decimals or separated digits require review.
  if (
    /\d\s+\d/u.test(normalized) ||
    /\d,(?!\d{3}(?:[^\d]|$))/u.test(normalized) ||
    /(?:^|[^0-9]),|[0-9]{4},/u.test(normalized)
  ) {
    return;
  }
  const value = normalized.replace(/[\s,]/gu, '');
  const match =
    /^(?:月薪|人民币|¥|cny)?(\d{1,9}(?:\.\d{1,3})?)(k|千|万|元)?(?:[-–—~至到](\d{1,9}(?:\.\d{1,3})?)(k|千|万|元)?)?(?:人民币)?(\/月|每月)?(?:[·•x*]?(\d{2})薪)?$/u.exec(
      value
    );
  if (!match) {
    return;
  }
  const unit = match[4] || match[2];
  if (!unit && !match[5] && !value.startsWith('月薪')) {
    return;
  }
  const scale = (s: string) =>
    s === 'k' || s === '千' ? 1000 : s === '万' ? 10000 : 1;
  const min = Math.round(Number(match[1]) * scale(match[2] || unit));
  const max = match[3] ? Math.round(Number(match[3]) * scale(unit)) : min;
  return { min, max, ...(match[6] ? { months: Number(match[6]) } : {}) };
}

function occurrences(
  text: string,
  token: string
): { positive: boolean; uncertain: boolean } {
  const word = normalize(token);
  let positive = false;
  let uncertain = false;
  if (!word) {
    return { positive, uncertain };
  }
  for (
    let i = text.indexOf(word);
    i >= 0;
    i = text.indexOf(word, i + word.length)
  ) {
    const end = i + word.length;
    if (
      (/^[a-z0-9]/u.test(word) && /[a-z0-9_]/u.test(text.charAt(i - 1))) ||
      (/[a-z0-9+#]$/u.test(word) && /[a-z0-9_+#]/u.test(text.charAt(end)))
    ) {
      continue;
    }
    if (
      /(?:非|无需|不用|不含|不涉及|不要求|不需要|不接受|不做|无|不是|拒绝|不安排|not|without|no)\s*(?:长期|任何|使用|经验|提供|强制)?\s*$/u.test(
        text.slice(Math.max(0, i - 16), i)
      ) ||
      /^\s*(?:非必需|非必须|不强制|不限|除外|无需|并非必要)/u.test(
        text.slice(end, end + 10)
      )
    ) {
      uncertain = true;
    } else {
      positive = true;
    }
  }
  return { positive, uncertain };
}

export function compareListing(
  job: Listing,
  rules: JobFilters,
  concerns: string[] = []
): Verdict {
  const rejected: string[] = [];
  const pending = [...concerns];
  const passed: string[] = [];
  const title = normalize(job.role);
  const jd = normalize(job.jd);
  const city = normalize(job.city);
  const company = normalize(job.company);
  function required(label: string, field: string, input: string): void {
    const words = terms(input);
    if (!words.length) {
      return;
    }
    if (!field) {
      pending.push(`缺少${label}`);
      return;
    }
    const hits = words.map((word) => ({ word, ...occurrences(field, word) }));
    const matched = hits
      .filter((item) => item.positive)
      .map((item) => item.word);
    if (matched.length) {
      passed.push(`${label}命中 ${matched.join('、')}`);
    } else if (hits.some((item) => item.uncertain)) {
      pending.push(`${label}存在否定表达`);
    } else {
      rejected.push(`${label}未命中 ${words.join('、')}`);
    }
  }
  if (!title && !terms(rules.roles).length) {
    pending.push('缺少职位名称');
  }
  required('职位名称', title, rules.roles);
  required('职责技能', jd, rules.skills);
  if (terms(rules.cities).length && /[/、,或;|]/u.test(city)) {
    pending.push('工作地有多个选项');
  } else {
    required('工作地', city, rules.cities);
  }
  for (const word of terms(rules.blocked)) {
    if (company.includes(normalize(word))) {
      rejected.push(`已屏蔽企业 · ${word}`);
    }
  }
  if (terms(rules.blocked).length && !company) {
    pending.push('未提供公司，无法核对屏蔽名单');
  }
  const content = `${title}\n${jd}`;
  for (const word of terms(rules.exclude)) {
    const hit = occurrences(content, word);
    if (hit.positive) {
      rejected.push(`排除词 · ${word}`);
    } else if (hit.uncertain) {
      pending.push(`「${word}」有否定语境`);
    }
  }
  if (!jd && terms(rules.exclude).length && !terms(rules.skills).length) {
    pending.push('缺少职责，无法排查排除词');
  }
  const min = threshold(rules.minimum);
  const pay = monthlySalary(job.salary);
  if (min === undefined) {
    pending.push('请核对月薪下限');
  } else if (pay && (pay.max < pay.min || !pay.min)) {
    pending.push('请核对薪资区间');
  } else if (min > 0) {
    const label = `${min / 1000}K`;
    if (!pay) {
      pending.push('月薪未标明或单位不明');
    } else if (pay.max < min) {
      rejected.push(`月薪上限低于 ${label}`);
    } else if (pay.min < min) {
      pending.push(`月薪区间跨过 ${label}`);
    } else {
      passed.push(`月薪达到 ${label}`);
    }
  }
  const preferences = terms(rules.prefer).filter(
    (word) => occurrences(content, word).positive
  );
  if (preferences.length) {
    passed.push(`偏好 · ${preferences.join('、')}`);
  }
  if (!rejected.length && !pending.length && !passed.length) {
    passed.push('未发现硬条件冲突');
  }
  return {
    group: rejected.length ? 'excluded' : pending.length ? 'check' : 'priority',
    score: preferences.length,
    reasons: [...rejected, ...pending, ...passed],
    version: MATCH_VERSION,
  };
}
