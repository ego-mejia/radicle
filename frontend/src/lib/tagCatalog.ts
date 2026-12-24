import type { TagEntry } from '../services/api/types';

/** What a tag means, for its tooltip: the description, then the rules. */
export function tagTitle(entry: TagEntry): string {
  return [entry.description, ...(entry.rules ?? []).map((r) => `• ${r}`)]
    .filter(Boolean)
    .join('\n');
}

export type CatalogError = { code: 'json' | 'list' | 'entry'; index?: number };

/** The JSON people import and export: [{"tag", "description", "rules"}]. */
export function catalogJson(entries: TagEntry[]): string {
  const clean = entries.map((e) => ({
    tag: e.tag,
    description: e.description ?? '',
    rules: e.rules ?? [],
  }));
  return JSON.stringify(clean, null, 2);
}

/** Read pasted or uploaded JSON. The server checks the tags themselves when it saves. */
export function parseCatalog(text: string): TagEntry[] | CatalogError {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { code: 'json' };
  }
  if (!Array.isArray(data)) return { code: 'list' };
  const out: TagEntry[] = [];
  for (const [index, item] of data.entries()) {
    const e = item as Record<string, unknown> | null;
    const rules = e?.rules ?? [];
    if (
      !e ||
      typeof e !== 'object' ||
      typeof e.tag !== 'string' ||
      !e.tag.trim() ||
      (e.description !== undefined && typeof e.description !== 'string') ||
      !Array.isArray(rules) ||
      rules.some((r) => typeof r !== 'string')
    )
      return { code: 'entry', index };
    out.push({
      tag: normalizeTag(e.tag),
      description: (e.description as string | undefined) ?? '',
      rules: rules as string[],
    });
  }
  return out;
}

export function normalizeTag(value: string): string {
  return value.trim().replace(/^#/, '').toLowerCase();
}

/** Import into a catalog: tags with the same name are updated, new ones go last. */
export function mergeImport(current: TagEntry[], imported: TagEntry[]): TagEntry[] {
  const byTag = new Map(imported.map((e) => [e.tag, e]));
  const kept = current.map((e) => {
    const next = byTag.get(e.tag);
    byTag.delete(e.tag);
    return next ?? e;
  });
  return [...kept, ...imported.filter((e) => byTag.has(e.tag))];
}

/** Rules typed one per line, without blank lines. */
export function rulesFromText(text: string): string[] {
  return text
    .split('\n')
    .map((r) => r.trim())
    .filter(Boolean);
}
