import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];

export type Skill = S['SkillOut'];
export type SkillDetail = S['SkillDetail'];
export type SkillVersionDetail = S['SkillVersionDetail'];
export type SkillFile = { path: string; content: string };

export const skillKeys = {
  all: ['skills'] as const,
  detail: (slug: string) => ['skills', slug] as const,
  version: (slug: string, n: number) => ['skills', slug, 'v', n] as const,
};

export async function fetchSkills(): Promise<Skill[]> {
  return unwrap(await api.GET('/api/v1/skills'));
}

export async function createSkill(body: S['SkillCreate']): Promise<SkillDetail> {
  return unwrap(await api.POST('/api/v1/skills', { body }));
}

export async function fetchSkill(slug: string): Promise<SkillDetail> {
  return unwrap(await api.GET('/api/v1/skills/{slug}', { params: { path: { slug } } }));
}

export async function fetchSkillVersion(slug: string, number: number) {
  return unwrap(
    await api.GET('/api/v1/skills/{slug}/versions/{number}', {
      params: { path: { slug, number } },
    }),
  );
}
