const DAY = 86400000;
// Evaluate instants in the requested zone. A repeated DST minute runs once, a missing minute is skipped.
export function nextOccurrence(
  after: Date,
  zone: string,
  time: string,
  until: Date
): Date | null | undefined {
  if (
    !zone.trim() ||
    !/^([01]\d|2[0-3]):[0-5]\d$/u.test(time) ||
    !Number.isFinite(after.getTime()) ||
    !Number.isFinite(until.getTime())
  )
    return;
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
    return;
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
