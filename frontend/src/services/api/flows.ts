import type { Definition } from '../../features/flows/lib/definition';
import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];

export type Flow = S['FlowOut'];
export type FlowDetail = Omit<S['FlowDetail'], 'definition'> & { definition: Definition | null };
export type FlowCopy = S['FlowCopy'];
export type FlowCreate = Omit<S['FlowCreate'], 'definition'> & { definition?: Definition };

export const flowKeys = {
  all: ['flows'] as const,
  list: (project?: string) => ['flows', 'list', project ?? ''] as const,
  detail: (slug: string, project?: string) => ['flows', 'detail', project ?? '', slug] as const,
  version: (slug: string, project: string | undefined, number: number) =>
    ['flows', 'version', project ?? '', slug, number] as const,
  prompt: (slug: string, ticket: string, lang: string) =>
    ['flows', 'prompt', slug, ticket, lang] as const,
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

/** The steps of one version: the published one is what a ticket follows. */
export async function fetchFlowVersion(
  slug: string,
  project: string | undefined,
  number: number,
): Promise<Definition> {
  const version = unwrap(
    await api.GET('/api/v1/flows/{slug}/versions/{number}', {
      params: { path: { slug, number }, query: { project } },
    }),
  );
  return version.definition as unknown as Definition;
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

/** The same steps as another flow, in a project or as a template for everyone (RAD-201). */
export async function copyFlow(
  slug: string,
  project: string | undefined,
  body: FlowCopy,
): Promise<FlowDetail> {
  return unwrap(
    await api.POST('/api/v1/flows/{slug}/copy', { ...at(slug, project), body }),
  ) as FlowDetail;
}

/** The flow with a ticket in it, to paste in your own Claude, Codex or agent. */
export async function fetchFlowPrompt(slug: string, ticket: string, lang: string) {
  const { text } = unwrap(
    await api.GET('/api/v1/flows/{slug}/prompt', {
      params: { path: { slug }, query: { ticket, lang: lang.startsWith('es') ? 'es' : 'en' } },
    }),
  );
  return text;
}
