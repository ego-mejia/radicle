import type { Definition } from '../../features/flows/lib/definition';
import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];

export type Flow = S['FlowOut'];
export type FlowDetail = Omit<S['FlowDetail'], 'definition'> & { definition: Definition | null };
export type FlowCreate = Omit<S['FlowCreate'], 'definition'> & { definition?: Definition };

export const flowKeys = {
  all: ['flows'] as const,
  list: (project?: string) => ['flows', 'list', project ?? ''] as const,
  detail: (slug: string, project?: string) => ['flows', 'detail', project ?? '', slug] as const,
};

/** Without a project, the calls are about the templates everyone sees. */
const at = (slug: string, project?: string) => ({
  params: { path: { slug }, query: { project } },
});

/** The project's own flows and the templates it has not overridden. */
export async function fetchFlows(project?: string): Promise<Flow[]> {
  return unwrap(await api.GET('/api/v1/flows', { params: { query: { project } } }));
}

export async function fetchFlow(slug: string, project?: string): Promise<FlowDetail> {
  return unwrap(await api.GET('/api/v1/flows/{slug}', at(slug, project))) as FlowDetail;
}

export async function createFlow(body: FlowCreate): Promise<FlowDetail> {
  return unwrap(await api.POST('/api/v1/flows', { body })) as FlowDetail;
}

/** Saves the draft; `since` is the `updated_at` the change started from. */
export async function saveFlowDraft(
  slug: string,
  project: string | undefined,
  body: { definition: Definition; since?: string },
) {
  return unwrap(await api.POST('/api/v1/flows/{slug}/versions', { ...at(slug, project), body }));
}

export async function publishFlowVersion(
  slug: string,
  project: string | undefined,
  number: number,
) {
  return unwrap(
    await api.POST('/api/v1/flows/{slug}/versions/{number}/publish', {
      params: { path: { slug, number }, query: { project } },
    }),
  );
}
