import { api, unwrap } from './client';
import type { components } from './schema';
import { skillKeys } from './skills';

type S = components['schemas'];
export type Correction = S['CorrectionOut'];
export type CorrectionList = S['CorrectionList'];

// Under ['skills']: approving a version changes which ones are still to learn.
export const correctionKeys = {
  recent: [...skillKeys.all, '', 'corrections'] as const,
  skill: (slug: string) => [...skillKeys.detail(slug), 'writing'] as const,
  of: (slug: string, n: number) => [...skillKeys.version(slug, n), 'corrections'] as const,
};

/** What people rewrote of what an agent wrote and no skill learned yet (RAD-196). */
export async function fetchCorrections(): Promise<CorrectionList> {
  return unwrap(await api.GET('/api/v1/corrections'));
}

/** The ones a skill version comes from, of those you can see. */
export async function fetchVersionCorrections(slug: string, number: number) {
  return unwrap(
    await api.GET('/api/v1/skills/{slug}/versions/{number}/corrections', {
      params: { path: { slug, number } },
    }),
  );
}
