import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];

export type Skill = S['SkillOut'];
export type SkillDetail = S['SkillDetail'];
export type SkillVersionDetail = S['SkillVersionDetail'];
export type SkillVersion = S['SkillVersionOut'];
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

export async function saveSkillDraft(slug: string, files: SkillFile[], note = '') {
  return unwrap(
    await api.POST('/api/v1/skills/{slug}/versions', {
      params: { path: { slug } },
      body: { files, note },
    }),
  );
}

type Step = 'submit' | 'approve' | 'reject';

export async function moveSkillVersion(slug: string, number: number, step: Step) {
  const params = { params: { path: { slug, number } } };
  if (step === 'submit')
    return unwrap(await api.POST('/api/v1/skills/{slug}/versions/{number}/submit', params));
  if (step === 'approve')
    return unwrap(await api.POST('/api/v1/skills/{slug}/versions/{number}/approve', params));
  return unwrap(await api.POST('/api/v1/skills/{slug}/versions/{number}/reject', params));
}

export async function assignSkill(slug: string, handle: string, on: boolean): Promise<Skill> {
  const params = { params: { path: { slug, handle } } };
  return unwrap(
    on
      ? await api.PUT('/api/v1/skills/{slug}/agents/{handle}', params)
      : await api.DELETE('/api/v1/skills/{slug}/agents/{handle}', params),
  );
}
