import { postingFields, unsafeListingText, type Listing } from "./job-rules";
import type { JobRow } from "./job-import";

// Everything here is a user-reviewed observation. Only the adapter can produce a BossReceipt.
export const observations = {
  listing: "列表摘要",
  detail: "职位详情",
  existing: "页面显示已有沟通",
  paired: "本人核对了稿件与平台附件",
  opened: "页面提示已开聊",
  requested: "页面提示已申请，未核实附件已发",
  automatic: "已申请，平台可能自动递交",
  reviewDialog: "停在递交确认框，需重新核对",
  file: "出现对应附件卡片，送达待核实",
  unknown: "操作结果未知，勿重复操作",
};
export interface Observation extends Listing {
  ref: string;
  at: number;
  event: keyof typeof observations;
  material?: string;
}
export type JobTarget = NonNullable<API.CareerPacket["boss_target"]>;

export const refPattern = /^[A-Za-z0-9_~-]{1,120}$/u;
const fields = ["company", "role", "team", "city", "salary", "jd"] as const;
const extra = Object.keys(postingFields) as (keyof typeof postingFields)[];
const allowed = new Set([...fields, ...extra, "ref", "at", "event", "material"]);
function valid(value: unknown, now: number): value is Observation {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Observation;
  return (
    Object.keys(v).every((k) => allowed.has(k)) &&
    typeof v.ref === "string" &&
    refPattern.test(v.ref) &&
    Number.isSafeInteger(v.at) &&
    v.at <= now &&
    v.at > now - 30 * 60000 &&
    typeof v.event === "string" &&
    Object.hasOwn(observations, v.event) &&
    (v.material === undefined ||
      (typeof v.material === "string" &&
        /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/u.test(v.material))) &&
    (v.event !== "paired" || !!v.material) &&
    fields.every((k) => typeof v[k] === "string") &&
    !!v.company.trim() &&
    !!v.role.trim() &&
    [...fields, ...extra].every(
      (k) =>
        v[k] === undefined ||
        (typeof v[k] === "string" &&
          v[k].length <= (k === "jd" ? 4000 : 120) &&
          !unsafeListingText(v[k]) &&
          !/[\p{Cc}\p{Cf}]/u.test(v[k]))
    )
  );
}
export function readObservations(detail: unknown, now = Date.now()): Observation[] | undefined {
  if (typeof detail !== "string" || detail.length > 160000) return;
  try {
    const rows: unknown = JSON.parse(detail);
    if (
      Array.isArray(rows) &&
      rows.length &&
      rows.length <= 20 &&
      rows.every((v): v is Observation => valid(v, now))
    )
      return rows;
  } catch {
    return;
  }
}

export function mergeObservations(current: Observation[], incoming: Observation[]) {
  const entries = new Map<string, Observation>();
  for (const row of [...current, ...incoming]) {
    const key = JSON.stringify([
      row.ref,
      row.event,
      row.material,
      ...fields.map((k) => row[k]),
      ...extra.map((k) => row[k]),
    ]);
    const old = entries.get(key);
    if (!old || old.at < row.at) entries.set(key, row);
  }
  return [...entries.values()].sort((a, b) => b.at - a.at);
}
export function observedRows(entries: Observation[]): JobRow[] {
  const seen = new Set<string>();
  const rows: JobRow[] = [];
  // The detail captured before a click may still say "立即沟通". Keep the original
  // observation, but use later evidence for the opt-in history filter.
  const contact = new Map<string, string>();
  for (const { ref, event } of entries) {
    if (["opened", "existing", "requested", "automatic", "file"].includes(event))
      contact.set(ref, "已沟通");
    else if (!contact.has(ref) && ["unknown", "reviewDialog"].includes(event))
      contact.set(ref, "待核实");
  }
  for (const { at, ref, ...job } of entries) {
    const status = contact.get(ref) ?? job.contact_status ?? "";
    const key = JSON.stringify([
      ref,
      ...fields.map((k) => job[k]),
      ...extra.map((k) => (k === "contact_status" ? status : (job[k] ?? ""))),
    ]);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({
      ref,
      company: job.company,
      role: job.role,
      team: job.team,
      city: job.city,
      salary: job.salary,
      jd: job.jd,
      experience: job.experience ?? "",
      education: job.education ?? "",
      industry: job.industry ?? "",
      size: job.size ?? "",
      funding: job.funding ?? "",
      activity: job.activity ?? "",
      contact_status: status,
      line: -(rows.length + 1),
      source: "BOSS 直聘 · 网页观察",
      browser: true,
      observed: new Date(at).toLocaleString("zh-CN"),
    });
  }
  return rows;
}

export function blockedEffect(
  ref: string,
  action: API.BossSelection["action"],
  entries: Observation[],
  records: (API.CareerRecord & {
    pending?: { value: Pick<API.CareerRecord, "manual_action"> };
  })[],
  attempts: API.BossAttempt[],
  via: "channel" | "browser" = "browser"
): boolean {
  return (
    entries.some(
      (row) =>
        row.ref === ref &&
        (["unknown", "requested", "automatic", "file", "reviewDialog"].includes(row.event) ||
          (action === "open" && ["opened", "existing"].includes(row.event)))
    ) ||
    records.some(
      (row) =>
        row.packet.boss_target?.ref === ref &&
        (row.channel_confirmed ||
          [row.manual_action, row.pending?.value.manual_action].some(
            (status) =>
              status === "uncertain" ||
              status === "submitted" ||
              (action === "open" && status === "contacted")
          ))
    ) ||
    attempts.some((a) => {
      if (a.review.posting.external_id !== ref || a.state === "skipped") return false;
      if (a.state !== "confirmed" || action === "open") return true;
      if (a.review.selection.action === "open") return false;
      // Only the channel can re-inspect receipt and permission after its own plain request.
      return !(
        via === "channel" &&
        action === "send" &&
        a.review.selection.action === "request" &&
        !a.review.automatic_delivery &&
        a.events.some((e) => e.kind === "requested" || e.kind === "accepted") &&
        !a.events.some((e) => ["sent", "declined", "failed"].includes(e.kind))
      );
    })
  );
}
