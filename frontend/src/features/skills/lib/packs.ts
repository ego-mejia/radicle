import type { PackLink, PackSkill, SkillPack } from '../../../services/api/skillPacks';

/** The picture each owner has on GitHub, kept in Radicle so the page asks nobody for it. */
const PICTURES = import.meta.glob<string>('../art/packs/*.jpg', {
  eager: true,
  import: 'default',
});

/** One added with a link has its picture in the server, since it was read. */
export const packPicture = (pack: Pick<SkillPack, 'id' | 'link'>): string | undefined =>
  pack.link
    ? pack.link.picture
      ? `/api/v1/skill-packs/${pack.id}/picture`
      : undefined
    : PICTURES[`../art/packs/${pack.id}.jpg`];

export const KINDS = ['code', 'plan', 'visual', 'write', 'data', 'security'] as const;
export type Kind = (typeof KINDS)[number];

/** The kinds of skill in a list, in a fixed order, with how many there are of each. */
export function kindsOf(skills: { kind: string | null }[]): { kind: Kind; count: number }[] {
  return KINDS.map((kind) => ({
    kind,
    count: skills.filter((s) => s.kind === kind).length,
  })).filter((k) => k.count > 0);
}

/** A text the catalog carries by language; English when it lacks the person's. */
export function inLanguage(text: Record<string, string> | null | undefined, language = 'en') {
  return text?.[language.slice(0, 2)] ?? text?.en ?? '';
}

/** The repository at a commit, in the folder the link points to; without one, its front page. */
export const commitUrl = (pack: SkillPack, commit = pack.commit) =>
  ['https://github.com', pack.repo, commit && `tree/${commit}`, commit && pack.link?.folder]
    .filter(Boolean)
    .join('/');

export type Doubt = PackLink['doubts'][number];

/** What to look at before installing these skills. Only a package added with a link has doubts:
 * the ones Radicle offers were looked at before. */
export function doubtsOf(pack: SkillPack, skills: PackSkill[] = pack.skills): Doubt[] {
  if (!pack.link) return [];
  const doubts: Doubt[] = [];
  if (!pack.license) doubts.push('license');
  if (skills.some((s) => isUnsure(s.risk))) doubts.push('unreviewed');
  if (skills.some((s) => isRisky(s.risk))) doubts.push('findings');
  return doubts;
}

export const isUnsure = (risk: string) => ['unknown', 'partial'].includes(risk);

export const isRisky = (risk: string) => ['medium', 'high', 'critical'].includes(risk);

export const compareUrl = (pack: SkillPack, since: string, commit: string) =>
  `https://github.com/${pack.repo}/compare/${since}...${commit}`;

/** The skill each package shows in its example, and whether its answer is code or a tree. */
export const SAMPLES: Record<string, { skill: string; look?: 'code' | 'phone' }> = {
  mattpocock: { skill: 'grill-me' },
  gstack: { skill: 'careful' },
  superpowers: { skill: 'systematic-debugging' },
  ponytail: { skill: 'ponytail', look: 'code' },
  'i-have-adhd': { skill: 'i-have-adhd' },
  nuwa: { skill: 'nuwa' },
  'book-to-skill': { skill: 'book-to-skill', look: 'code' },
  'icm-architect': { skill: 'icm-architect', look: 'code' },
  skillspector: { skill: 'skill-inspector' },
  bughunter: { skill: 'hunt-idor' },
  'ego-mejia': { skill: 'visual-check', look: 'phone' },
};
