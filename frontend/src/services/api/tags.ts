import { api, unwrap } from './client';
import type { TagEntry } from './types';

export const tagKeys = {
  catalog: (key: string) => ['tag-catalog', key.toUpperCase()] as const,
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
