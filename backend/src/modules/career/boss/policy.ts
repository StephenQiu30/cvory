import {
  type ApiSchemas,
  parseContractInput,
  throwHttpError,
} from '../../../common';
import type {
  BossConnection,
  BossPosting,
  Prisma,
} from '../../../generated/prisma/client';
import type { Capability } from './adapter';
import {
  compareListing,
  emptyFilters,
  MATCH_VERSION,
  publicQuery,
  threshold,
} from './matching';
import { retentionDays } from '../records.service';
export type Tx = Prisma.TransactionClient;
export type Control = Pick<ApiSchemas['BossControl'], 'grant_id' | 'revision'>;
export const DAY = 86400000;

export async function lockOwner(tx: Tx, user: string): Promise<void> {
  // Serialize only short state transitions. Navigation, gateway calls and Kafka are outside this lock.
  const users = await tx.$queryRaw<
    Array<{ disabled: boolean }>
  >`SELECT disabled FROM users WHERE id=${user} FOR UPDATE`;
  if (!users.length || users[0].disabled) {
    throwHttpError(403, '当前账号不可执行此操作');
  }
}

export function assertActive(
  conn: BossConnection | null,
  check: Control,
  required: Capability[],
  now = new Date(),
  allowPaused = false
): asserts conn is BossConnection {
  if (conn?.grant_id !== check.grant_id || conn.revision !== check.revision) {
    throwHttpError(409, '渠道状态已变化，请刷新后核对');
  }
  if (
    conn.revoked_at ||
    conn.expires_at <= now ||
    conn.purge_at <= now ||
    conn.granted_at.getTime() + retentionDays() * DAY <
      conn.purge_at.getTime() ||
    (!allowPaused && conn.paused) ||
    !required.every((c) => conn.capabilities.includes(c))
  ) {
    throwHttpError(403, '授权已暂停、已过期或未包含所需操作');
  }
}

export function checkFilters(filters: ApiSchemas['BossFilters']): void {
  if (
    threshold(filters.minimum) === undefined ||
    !publicQuery(filters).trim() ||
    [filters.roles, filters.skills, filters.cities].some((s) =>
      /https?:\/\/|(?:cookie|token|sessionid)=/iu.test(s)
    )
  ) {
    throwHttpError(422, '请至少提供一个有效的检索词，并核对月薪和检索内容');
  }
}

export function candidate(
  row: BossPosting,
  connection: BossConnection
): ApiSchemas['BossCandidate'] {
  const posting = parseContractInput('BossPosting', row.details);
  const filters = connection.filters
    ? parseContractInput('BossFilters', connection.filters)
    : emptyFilters;
  const verdict = compareListing(posting, filters);
  return {
    id: row.id,
    current:
      !!connection.current_run &&
      connection.current_run === row.observed_run &&
      connection.rule_version === MATCH_VERSION &&
      !connection.last_error &&
      !connection.sync_token,
    version: row.version,
    posting,
    changed_at: row.changed_at.toISOString(),
    observed_at: row.observed_at.toISOString(),
    group: posting.active ? verdict.group : 'excluded',
    score: verdict.score,
    reasons: posting.active
      ? verdict.reasons
      : ['岗位已下架', ...verdict.reasons],
  };
}

// Evaluate instants in the requested zone. A repeated DST minute runs once, a missing minute is skipped.
export function nextDaily(
  after: Date,
  zone: string,
  time: string,
  until: Date
): Date | null {
  let fmt: Intl.DateTimeFormat;
  try {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
  } catch {
    throwHttpError(422, '请选择有效时区');
  }
  const [h, m] = time.split(':').map(Number);
  const wall = (ms: number): number => {
    const p = Object.fromEntries(
      fmt.formatToParts(ms).map((part) => [part.type, Number(part.value)])
    );
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  };
  const start = wall(after.getTime());
  const midnight = Math.floor(start / DAY) * DAY;
  for (let i = 0; i < 4; i++) {
    const target = midnight + i * DAY + (h * 60 + m) * 60000;
    if (target <= start) {
      continue;
    }
    const matches = new Set<number>();
    for (const delta of [-DAY, 0, DAY]) {
      const epoch = target + delta;
      const candidateTime = target - (wall(epoch) - epoch);
      if (wall(candidateTime) === target) {
        matches.add(candidateTime);
      }
    }
    const value = Math.min(...matches);
    if (!Number.isFinite(value) || value <= after.getTime()) {
      continue;
    }
    return value < until.getTime() ? new Date(value) : null;
  }
  return null;
}
