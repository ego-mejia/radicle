import { api, unwrap } from './client';
import type { components } from './schema';
import { skillKeys } from './skills';

export type SkillMatch = components['schemas']['SkillMatch'];
export type SkillSearch = components['schemas']['SkillSearchOut'];

/** Under `skills`: installing one or giving it to an agent refreshes what was found. */
export const skillSearchKey = (q: string) => [...skillKeys.all, '/search', q] as const;

export async function searchSkills(q: string): Promise<SkillSearch> {
  return unwrap(await api.GET('/api/v1/skill-search', { params: { query: { q, limit: 12 } } }));
}
