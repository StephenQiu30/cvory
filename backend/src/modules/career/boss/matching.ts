// Pure rules shared by the browser preview and the channel worker. No I/O.
export const MATCH_VERSION = 2;
export const baseLabels = {
  roles: '职位关键词',
  skills: '职责技能词',
  cities: '工作地',
  prefer: '优先考虑',
  exclude: '排除词',
  minimum: '最低月薪（K）',
  blocked: '屏蔽企业',
};
export const emptyFilters = {
  roles: '',
  skills: '',
  cities: '',
  minimum: '',
  exclude: '',
  blocked: '',
  prefer: '',
};
export const extraFilters = {
  years: '工作年限',
  degree: '最高学历',
  qualification_mode: '经验与学历的处理方式',
  target_salary: '期望月薪区间（K）',
  industries: '行业',
  sizes: '公司规模',
  financing: '融资阶段',
  active_days: '最近活跃天数',
  skip_contacted: '排除已沟通或已投递',
};
export const postingFields = {
  experience: '经验要求',
  education: '学历要求',
  industry: '行业',
  size: '公司规模',
  funding: '融资阶段',
  activity: '招聘方活跃度',
  contact_status: '沟通状态',
};
export const degrees = ['中专', '高中', '大专', '本科', '硕士', '博士'];
export const filterLabels = { ...baseLabels, ...extraFilters };
export function filterSummary(rules: JobFilters): string[] {
  return (Object.keys(filterLabels) as Array<keyof JobFilters>)
    .filter((key) => rules[key])
    .map((key) => {
      const value =
        key === 'qualification_mode'
          ? rules[key] === 'prefer'
            ? '仅优先排序'
            : '按硬条件筛选'
          : key === 'skip_contacted'
            ? '是'
            : rules[key];
      return `${filterLabels[key]} · ${value}`;
    });
}
export function filtersEqual(a: JobFilters, b: JobFilters): boolean {
  return (Object.keys(filterLabels) as Array<keyof JobFilters>).every(
    (k) => a[k] === b[k]
  );
}
export type JobFilters = typeof emptyFilters &
  Partial<Record<keyof typeof extraFilters, string>>;
export interface Listing extends Partial<
  Record<keyof typeof postingFields, string>
> {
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
/** Table cells and browser observations must contain plain job text only. */
export function unsafeListingText(text: string): boolean {
  return /(?:[a-z][a-z\d+.-]{0,20}:\/\/|www\.|\b(?:javascript|data|mailto):|(?:access[_-]?token|token|cookie|session[_-]?id|password|authorization|密码|口令|验证码)\s*[:=]|\bbearer\s+\S+)/iu.test(
    text.normalize('NFKC')
  );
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

function desiredRange(value: string) {
  const v = normalize(value).replace(/\s+/gu, '');
  const m =
    /^(\d{1,6}(?:\.\d{1,3})?)k?[-–—~至到](\d{1,6}(?:\.\d{1,3})?)k?$/u.exec(v);
  if (!m) return;
  const min = threshold(m[1]);
  const max = threshold(m[2]);
  return min && max && min <= max ? { min, max } : undefined;
}

/** This validation runs at the form, channel and extension boundaries. */
export function filterIssue(rules: JobFilters): string {
  if (threshold(rules.minimum) === undefined)
    return '最低月薪请填正数，例如 25 表示每月 25,000 元。';
  if (
    rules.years &&
    (!/^\d{1,2}(?:\.\d{1,2})?$/u.test(normalize(rules.years)) ||
      Number(normalize(rules.years)) > 60)
  )
    return '工作年限请填 0 至 60 之间的数字，可保留两位小数。';
  if (rules.degree && !degrees.includes(rules.degree))
    return '请从列表选择最高学历。';
  if (
    rules.qualification_mode &&
    !['required', 'prefer'].includes(rules.qualification_mode)
  )
    return '请核对经验与学历的处理方式。';
  if (rules.skip_contacted && rules.skip_contacted !== 'yes')
    return '请核对沟通状态条件。';
  if (
    rules.active_days &&
    (!/^[1-9]\d{0,2}$/u.test(normalize(rules.active_days)) ||
      Number(normalize(rules.active_days)) > 365)
  )
    return '最近活跃天数请填 1 至 365 的整数。';
  if (rules.target_salary && !desiredRange(rules.target_salary))
    return '期望月薪区间请按从低到高填写，例如 12-18K。';
  return '';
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

type Fit = 'fits' | 'miss' | 'unclear';
interface Evidence {
  text: string;
  fit: Fit;
}

// A span in a work history or a calendar year isn't an experience requirement.
// Read labelled fields first, but surface a conflicting requirement in the JD.
function experienceEvidence(
  raw: string,
  years: number,
  field: boolean
): Evidence[] {
  const value = normalize(raw);
  const found: Evidence[] = [];
  const matches = value.matchAll(
    /无(?:工作)?经验要求|(?:工作)?经验不限|不限(?:工作)?经验|无(?:需|须)(?:工作)?经验|(?<![\d.])(\d{1,2}(?:\.\d+)?)\s*(?:[-~–—至到]\s*(\d{1,2}(?:\.\d+)?)\s*)?年\s*(以上|及以上|及以内|以内|以下|\+)?/gu
  );
  for (const match of matches) {
    const text = match[0].trim();
    const start = match.index;
    const before = value.slice(Math.max(0, start - 10), start);
    const after = value.slice(
      start + match[0].length,
      start + match[0].length + 25
    );
    if (!match[1]) {
      found.push({ text, fit: 'fits' });
      continue;
    }
    if (
      !field &&
      !/(?:经验|年限|要求|至少|具备|拥有)\s*[:：]?\s*$/u.test(before) &&
      !/^[^，。,;；]{0,15}(?:经验|经历|工作年限)/u.test(after) &&
      !(
        match[2] &&
        /^\s*[,，、/| ]?\s*(?:本科|大专|硕士|博士|学历|研究生)/u.test(after)
      )
    )
      continue;
    const n = Number(match[1]);
    const upperOnly = /^(?:及以内|以内|以下)$/u.test(match[3] || '');
    const lower = upperOnly ? 0 : n;
    const upper = upperOnly ? n : match[2] ? Number(match[2]) : Infinity;
    const optional =
      /(?:不要求|无需|不需要|无需满|不强制)\s*$/u.test(before) ||
      /^[^，。,;；]{0,18}(?:优先|加分|非必须|非硬性)/u.test(after);
    const relaxed = /放宽|可议|可适当降低|优秀.*不限/u.test(value);
    const fit =
      optional ||
      lower > upper ||
      n > 60 ||
      (years < lower && relaxed) ||
      (years > upper && !upperOnly)
        ? 'unclear'
        : years < lower || years > upper
          ? 'miss'
          : 'fits';
    found.push({ text, fit });
  }
  if (field && value === '不限') found.push({ text: value, fit: 'fits' });
  return found;
}

function degreeEvidence(
  raw: string,
  degree: string,
  field: boolean
): Evidence[] {
  const value = normalize(raw);
  const found: Evidence[] = [];
  for (const m of value.matchAll(
    /学历不限|不限学历|无学历要求|中专|高中|大专|专科|本科|学士|硕士|研究生|博士/gu
  )) {
    const text = m[0];
    const rank = degrees.indexOf(
      text === '学士'
        ? '本科'
        : text === '研究生'
          ? '硕士'
          : text === '专科'
            ? '大专'
            : text
    );
    const after = value.slice(
      m.index + text.length,
      m.index + text.length + 14
    );
    const before = value.slice(Math.max(0, m.index - 8), m.index);
    if (rank < 0) {
      found.push({ text, fit: 'fits' });
      continue;
    }
    if (
      !field &&
      /^(?:生?(?:院校|教学|课程|教育|招生|导师|用户|项目|辅导)|学生|实习生|生导师)/u.test(
        after.slice(0, 4)
      )
    )
      continue;
    const optional =
      /(?:非|不要求|不需要|或|不限)\s*$/u.test(before) ||
      /^[^，。,;；]{0,8}(?:优先|加分|不限|或|以下)/u.test(after);
    const candidate = degrees.indexOf(degree);
    const fit =
      optional ||
      (candidate < rank && /放宽|可议|优秀.*不限/u.test(value)) ||
      (candidate !== rank && rank < 2 && candidate < 2)
        ? 'unclear'
        : candidate >= rank
          ? 'fits'
          : 'miss';
    found.push({ text, fit });
  }
  if (field && value === '不限') found.push({ text: value, fit: 'fits' });
  return found;
}

function activeWithin(raw: string, limit: number): Fit {
  const text = normalize(raw).replace(/\s+/gu, '');
  if (/^(?:刚刚|今日|今天|当前|在线|刚刚在线)(?:活跃)?$/u.test(text))
    return 'fits';
  const elapsed = /^(\d{1,6})(分钟|小时)前(?:活跃)?$/u.exec(text);
  if (elapsed) {
    const minutes = Number(elapsed[1]) * (elapsed[2] === '小时' ? 60 : 1);
    return minutes <= limit * 24 * 60 ? 'fits' : 'miss';
  }
  if (/^(昨日|昨天)(?:活跃)?$/u.test(text)) return 'fits';
  const m = /^(?:近)?(\d{1,3})天(前|内)?(?:活跃)?$/u.exec(text);
  if (!m || (!m[2] && !text.startsWith('近'))) return 'unclear';
  if (Number(m[1]) <= limit) return 'fits';
  return m[2] === '前' ? 'miss' : 'unclear';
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
  let bonus = 0;
  const issue = filterIssue(rules);
  if (issue && min !== undefined) pending.push(issue);
  function qualification(label: string, evidence: Evidence[]) {
    const states = new Set(evidence.map((item) => item.fit));
    const basis = [...new Set(evidence.map((item) => item.text))]
      .slice(0, 3)
      .join('、');
    const fit = states.size === 1 ? evidence[0].fit : 'unclear';
    const reason = basis ? `${label} · ${basis}` : `缺少明确${label}`;
    if (rules.qualification_mode === 'prefer') {
      if (fit === 'fits') {
        passed.push(`偏好 · ${reason}`);
        bonus++;
      }
      return;
    }
    if (fit === 'fits') passed.push(reason);
    else if (fit === 'miss' && /放宽|可适当降低|条件优秀可议/u.test(jd))
      pending.push(`${reason}，可能放宽，请核实`);
    else if (fit === 'miss') rejected.push(`${label}不符 · ${basis}`);
    else
      pending.push(
        states.size > 1 ? `${label}存在冲突 · ${basis}` : `${reason}，请核实`
      );
  }
  if (rules.years && !issue) {
    const years = Number(normalize(rules.years));
    qualification('经验要求', [
      ...experienceEvidence(job.experience ?? '', years, true),
      ...experienceEvidence(jd, years, false),
    ]);
  }
  if (rules.degree && !issue)
    qualification('学历要求', [
      ...degreeEvidence(job.education ?? '', rules.degree, true),
      ...degreeEvidence(jd, rules.degree, false),
    ]);
  for (const [label, actual, expected] of [
    ['行业', job.industry, rules.industries],
    ['公司规模', job.size, rules.sizes],
    ['融资阶段', job.funding, rules.financing],
  ] as const) {
    if (expected) required(label, normalize(actual ?? ''), expected);
  }
  if (rules.active_days && !issue) {
    const activity = job.activity ?? '';
    const fit = activeWithin(activity, Number(normalize(rules.active_days)));
    if (fit === 'unclear') pending.push('招聘方活跃时间待核实');
    else if (fit === 'miss') rejected.push(`活跃时间超出范围 · ${activity}`);
    else passed.push(`近期活跃 · ${activity}`);
  }
  if (rules.skip_contacted === 'yes') {
    const status = normalize(job.contact_status ?? '');
    if (/^(?:已沟通|继续沟通|已投递|已申请|已发送简历)$/u.test(status))
      rejected.push('已有沟通或投递记录');
    else if (/^(?:未沟通|立即沟通|未联系)$/u.test(status))
      passed.push('页面未显示已有沟通');
    else pending.push('沟通记录待核实');
  }
  const target = desiredRange(rules.target_salary ?? '');
  if (
    target &&
    pay &&
    pay.min > 0 &&
    pay.min <= pay.max &&
    pay.min <= target.max &&
    pay.max >= target.min
  ) {
    passed.push('偏好 · 薪资与期望区间重叠');
    bonus++;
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
    score: preferences.length + bonus,
    reasons: [...rejected, ...pending, ...passed],
    version: MATCH_VERSION,
  };
}
