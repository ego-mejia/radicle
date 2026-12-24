import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];

export type SkillPack = S['SkillPackOut'];
export type PackSkill = S['PackSkillOut'];
export type SkillPackDetail = S['SkillPackDetail'];
export type InstalledSkill = S['InstalledSkill'];
export type PackChanges = S['PackChanges'];
export type PackLink = S['PackLinkOut'];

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

/** Asks for a repository on GitHub to be read; `link.state` says how it goes. */
export async function addSkillPack(url: string): Promise<SkillPackDetail> {
  return unwrap(await api.POST('/api/v1/skill-packs', { body: { url } }));
}

export async function removeSkillPackLink(id: string): Promise<void> {
  unwrap(await api.DELETE('/api/v1/skill-packs/{pack_id}/link', at(id)));
}

/** Without `skills`, the whole package. `accept`: the person saw its doubts and wants it. */
export async function installSkillPack(
  id: string,
  skills?: string[],
  accept?: boolean,
): Promise<SkillPackDetail> {
  return unwrap(
    await api.POST('/api/v1/skill-packs/{pack_id}/install', {
      ...at(id),
      body: { skills, accept },
    }),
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
