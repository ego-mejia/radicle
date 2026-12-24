import { api, unwrap } from './client';

export const tagKeys = {
  catalog: (key: string) => ['tag-catalog', key.toUpperCase()] as const,
};

const path = (key: string) => ({ params: { path: { key } } });

export async function fetchTagCatalog(key: string) {
  return unwrap(await api.GET('/api/v1/projects/{key}/tag-catalog', path(key)));
}
