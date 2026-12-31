import { postingFields, unsafeListingText } from "./matching.js";

// A page can offer observations or veto an operation. It cannot issue an instruction
// to the extension. Only requests from the extension popup enter the worker.
function contactLocal(expected, request) {
  if (
    location.origin !== expected.origin ||
    !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) ||
    !/^\/career\/?$/.test(location.pathname)
  )
    return false;
  const markers = document.querySelectorAll("[data-cvory-screening]");
  const element = markers[0];
  if (
    markers.length !== 1 ||
    !element.getClientRects().length ||
    element.dataset.cvoryScreening !== expected.payload
  )
    return false;
  if (!request) return true;
  if (request.entries && document.visibilityState !== "visible") return false;
  const event = new CustomEvent(
    request.entries ? "cvory:boss-import" : "cvory:boss-check",
    {
      detail: JSON.stringify(request.entries || request),
      bubbles: true,
      cancelable: true,
    },
  );
  return !element.dispatchEvent(event);
}

export async function localPage(source, request) {
  if (!source) return false;
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: source.tab, documentIds: [source.doc] },
      func: contactLocal,
      args: [
        { origin: source.origin, payload: source.payload },
        request ?? null,
      ],
    });
    return res?.frameId === 0 && res.result === true;
  } catch {
    return false;
  }
}

// Explicitly construct the public summary. Do not serialize the page object,
// a file name, a URL, a contact id, a recruiter, or an authenticated identity.
export function summary(row) {
  if (!/^[A-Za-z0-9_~-]{1,120}$/.test(row.id) || !row.role || !row.company)
    return;
  const dto = { ref: row.id };
  for (const key of [
    "role",
    "company",
    "team",
    "city",
    "salary",
    "jd",
    ...Object.keys(postingFields),
  ]) {
    const value = row[key];
    if (value === undefined) continue;
    if (
      typeof value !== "string" ||
      value.length > (key === "jd" ? 4000 : 120) ||
      unsafeListingText(value) ||
      /[\p{Cc}\p{Cf}]/u.test(value)
    )
      return;
    dto[key] = value;
  }
  return dto;
}
export function readQueue(queue, now = Date.now()) {
  if (!queue) return [];
  return queue.filter((row) => row.at > now - 30 * 60000);
}

export function enqueue(old, rows, event, material, at = Date.now()) {
  const added = rows.map((job) => ({
    ...job,
    at,
    event,
    ...(material ? { material: material.id } : {}),
  }));
  // A detail can enrich an earlier card, but never overwrite conflicting fields.
  const rest = old.filter(
    (row) =>
      !added.some(
        (next) =>
          row.ref === next.ref &&
          (row.event === event || row.event === "listing") &&
          Object.keys(row).every(
            (key) =>
              key === "at" ||
              key === "event" ||
              !row[key] ||
              next[key] === row[key],
          ),
      ),
  );
  return [...added, ...rest];
}
