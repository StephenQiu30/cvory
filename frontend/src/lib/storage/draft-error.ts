// Only messages written for the person editing the draft may reach the UI.
// Parser failures, browser exceptions and server responses can contain private data.
export class DraftError extends Error {}

export function draftErrorMessage(cause: unknown, fallback: string) {
  return cause instanceof DraftError ? cause.message : fallback;
}
