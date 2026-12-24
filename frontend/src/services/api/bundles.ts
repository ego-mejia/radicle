import { api, unwrap } from './client';
import type { components } from './schema';

/** The .radicle file (ADR 0054): share an agent, a skill, a prompt, a view (RAD-178) or a tour
 * (RAD-211) with another Radicle. */
export type BundleKind = 'agent' | 'skill' | 'prompt' | 'view' | 'tour';

/** Where the .radicle file of an agent, a skill or an agent's prompt downloads from. */
export function bundleUrl(kind: BundleKind, ref: string): string {
  const id = encodeURIComponent(ref);
  if (kind === 'skill') return `/api/v1/skills/${id}/bundle`;
  if (kind === 'view') return `/api/v1/views/${id}/bundle`;
  if (kind === 'tour') return `/api/v1/assistant/tours/${id}/bundle`;
  return kind === 'prompt' ? `/api/v1/agents/${id}/prompt/bundle` : `/api/v1/agents/${id}/bundle`;
}

export type BundlePlan = components['schemas']['BundlePlanOut'];
export type BundleItem = components['schemas']['BundleItemOut'];

function form(file: File, agent?: string): FormData {
  const body = new FormData();
  body.append('file', file);
  if (agent) body.append('agent', agent);
  return body;
}

/** What the file brings and what importing it would create, update or leave as it is. */
export async function previewBundle(file: File, agent?: string): Promise<BundlePlan> {
  // openapi-fetch sends FormData as is.
  return unwrap(await api.POST('/api/v1/bundles/preview', { body: form(file, agent) as never }));
}

/** Import it: every version waits in To approve. */
export async function importBundle(file: File, agent?: string): Promise<BundlePlan> {
  return unwrap(await api.POST('/api/v1/bundles/import', { body: form(file, agent) as never }));
}
