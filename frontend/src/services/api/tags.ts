import { api, unwrap } from './client';
import type { TagDraft, TagEntry } from './types';

export const tagKeys = {
  catalog: (key: string) => ['tag-catalog', key.toUpperCase()] as const,
  suggest: (key: string, draft: TagDraft) => ['tag-suggest', key.toUpperCase(), draft] as const,
};

const path = (key: string) => ({ params: { path: { key } } });

export async function fetchTagCatalog(key: string) {
  return unwrap(await api.GET('/api/v1/projects/{key}/tag-catalog', path(key)));
}

/** Replace the project's own entries (the template's are edited in the template). */
export async function putTagCatalog(key: string, entries: TagEntry[]) {
  return unwrap(
    await api.PUT('/api/v1/projects/{key}/tag-catalog', {
      ...path(key),
      body: { entries, mode: 'replace' },
    }),
  );
}

/** Tags whose checked rules the ticket meets, and how each rule fares. */
export async function suggestTags(key: string, draft: TagDraft) {
  return unwrap(
    await api.POST('/api/v1/projects/{key}/tag-catalog/suggest', { ...path(key), body: draft }),
  );
}
