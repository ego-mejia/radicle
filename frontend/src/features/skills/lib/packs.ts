import type { PackSkill } from '../../../services/api/skillPacks';

/** The picture each owner has on GitHub, kept in Radicle so the page asks nobody for it. */
const PICTURES = import.meta.glob<string>('../art/packs/*.jpg', {
  eager: true,
  import: 'default',
});

export const packPicture = (id: string): string | undefined => PICTURES[`../art/packs/${id}.jpg`];

export const KINDS = ['code', 'plan', 'visual', 'write', 'data', 'security'] as const;
export type Kind = (typeof KINDS)[number];

/** The kinds of skill in a list, in a fixed order, with how many there are of each. */
export function kindsOf(skills: PackSkill[]): { kind: Kind; count: number }[] {
  return KINDS.map((kind) => ({
    kind,
    count: skills.filter((s) => s.kind === kind).length,
  })).filter((k) => k.count > 0);
}

/** A text the catalog carries by language; English when it lacks the person's. */
export function inLanguage(text: Record<string, string> | null | undefined, language = 'en') {
  return text?.[language.slice(0, 2)] ?? text?.en ?? '';
}
