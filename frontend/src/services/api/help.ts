// The Help page (RAD-184): what Radicle does, with a tour per feature.

import { api, unwrap } from './client';
import type { components } from './schema';

export type HelpFeature = components['schemas']['FeatureOut'];

export const helpKeys = {
  all: ['help'] as const,
  features: (lang: string) => ['help', lang] as const,
};

export async function fetchFeatures(lang: string): Promise<HelpFeature[]> {
  const language = lang.startsWith('es') ? ('es' as const) : ('en' as const);
  const query = { language };
  return unwrap(await api.GET('/api/v1/assistant/features', { params: { query } })).items;
}

export async function markSeen(key: string): Promise<void> {
  const params = { path: { key } };
  unwrap(await api.PUT('/api/v1/assistant/features/{key}/seen', { params }));
}
