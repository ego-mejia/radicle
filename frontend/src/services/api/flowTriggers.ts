import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];

export type FlowTrigger = S['FlowTriggerOut'];
export type FlowTriggerIn = S['FlowTriggerIn'];
export type FlowCost = S['FlowCostOut'];

export const flowTriggerKeys = {
  trigger: (slug: string, project: string) => ['flows', 'trigger', project, slug] as const,
  cost: (slug: string, project: string, ticket?: string) =>
    ['flows', 'cost', project, slug, ticket ?? ''] as const,
};

const at = (slug: string, project: string) => ({ params: { path: { slug }, query: { project } } });

/** What starts the flow in the project: a person, a time or something on GitHub (RAD-197). */
export async function fetchFlowTrigger(slug: string, project: string): Promise<FlowTrigger> {
  return unwrap(await api.GET('/api/v1/flows/{slug}/trigger', at(slug, project)));
}

export async function setFlowTrigger(
  slug: string,
  project: string,
  body: FlowTriggerIn,
): Promise<FlowTrigger> {
  return unwrap(await api.PUT('/api/v1/flows/{slug}/trigger', { ...at(slug, project), body }));
}

/** What the next run may take, in minutes of your agents and in tokens. */
export async function fetchFlowCost(
  slug: string,
  project: string,
  ticket?: string,
): Promise<FlowCost> {
  return unwrap(
    await api.GET('/api/v1/flows/{slug}/cost', {
      params: { path: { slug }, query: { project, ticket } },
    }),
  );
}
