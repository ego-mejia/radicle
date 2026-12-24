export function normalizeTag(value: string): string {
  return value.trim().replace(/^#/, '').toLowerCase();
}

/** Rules typed one per line, without blank lines. */
export function rulesFromText(text: string): string[] {
  return text
    .split('\n')
    .map((r) => r.trim())
    .filter(Boolean);
}
