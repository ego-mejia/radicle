import type { Skill } from '../../../services/api/skills';

/** In use (an approved version exists), to approve (newest in review), off, or draft. */
export type SkillState = 'ok' | 'review' | 'draft' | 'off';

export function skillState(skill: Skill): SkillState {
  if (skill.latest?.status === 'in_review') return 'review';
  if (!skill.allowed) return 'off';
  if (skill.approved_version) return 'ok';
  return 'draft';
}

export const STATE_TONE = {
  ok: 'accent',
  review: 'warning',
  draft: 'neutral',
  off: 'neutral',
} as const;

/** A slug from a name: lowercase ASCII words joined by dashes. */
export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}
