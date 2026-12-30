/** Preserve the writer's exact dates. Different mentions prompt a review, never an automatic correction. */
export function datesToCheck(source: string, other: string) {
  if (!other.trim()) return [];
  const tokens = (text: string) =>
    text.match(
      /(?:19|20)\d{2}(?:(?:年|[-./])(?:1[0-2]|0?[1-9])月?|年)|(?:十[一二]?|[一二三四五六七八九]|1[0-2]|0?[1-9])月/gu
    ) ?? [];
  const dates = [...new Set([...tokens(source), ...tokens(other)])];
  return dates.length > 1 ? dates : [];
}

export function prepareContact(
  role: string,
  requirement: string,
  evidence: string,
  unknown: boolean
) {
  const target = role.trim(),
    need = requirement.trim(),
    fact = evidence.trim();
  if (!target || !need || (!unknown && !fact)) return "";
  if (unknown)
    return `您好，我想了解${target}。岗位提到“${need}”，请问这是入职前必须具备的条件吗？`;
  return `您好，我想应聘${target}。看到岗位提到“${need}”。我的相关经历是${fact.replace(/[。.!！]+$/u, "")}。方便进一步沟通吗？`;
}
export function replaceLine(original: string, index: number, value: string) {
  const lines = original.split("\n");
  if (!lines[index]?.trim() || !value.trim() || /[\r\n]/.test(value)) return original;
  lines[index] = value;
  return lines.join("\n");
}
export function unsupportedNumbers(original: string, edited: string) {
  const tokens = (text: string) => text.match(/\d+(?:\.\d+)?%?/g) ?? [];
  const allowed = new Set(tokens(original));
  return tokens(edited).filter((t) => !allowed.has(t));
}
