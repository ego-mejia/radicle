import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];

export type SkillPack = S['SkillPackOut'];
export type PackSkill = S['PackSkillOut'];
export type SkillPackDetail = S['SkillPackDetail'];
export type InstalledSkill = S['InstalledSkill'];
export type PackChanges = S['PackChanges'];

/** Under `skills`, so whatever changes a skill refreshes the packages too. No skill can be
 * called `/packs`, so it never takes the place of one's detail. */
export const packKeys = {
  all: ['skills', '/packs'] as const,
  detail: (id: string) => ['skills', '/packs', id] as const,
};

const at = (id: string) => ({ params: { path: { pack_id: id } } });

export async function fetchSkillPacks(): Promise<SkillPack[]> {
  return unwrap(await api.GET('/api/v1/skill-packs'));
}

export async function fetchSkillPack(id: string): Promise<SkillPackDetail> {
  return unwrap(await api.GET('/api/v1/skill-packs/{pack_id}', at(id)));
}

/** Without `skills`, the whole package. */
export async function installSkillPack(id: string, skills?: string[]): Promise<SkillPackDetail> {
  return unwrap(
    await api.POST('/api/v1/skill-packs/{pack_id}/install', { ...at(id), body: { skills } }),
  );
}

export async function fetchPackChanges(id: string): Promise<PackChanges> {
  return unwrap(await api.GET('/api/v1/skill-packs/{pack_id}/changes', at(id)));
}

export async function updateSkillPack(id: string, commit: string): Promise<PackChanges> {
  return unwrap(
    await api.POST('/api/v1/skill-packs/{pack_id}/update', { ...at(id), body: { commit } }),
  );
}

export async function uninstallSkillPack(id: string): Promise<string[]> {
  return unwrap(await api.DELETE('/api/v1/skill-packs/{pack_id}', at(id))).skills;
}

export async function allowSkill(slug: string, allowed: boolean) {
  return unwrap(
    await api.PUT('/api/v1/skills/{slug}/allowed', {
      params: { path: { slug } },
      body: { allowed },
    }),
  );
}
