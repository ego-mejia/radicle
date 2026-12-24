import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];
export type PlanRow = S['PlanRowOut'];
export type PlanView = S['PlanViewOut'];
export type PlanViewSummary = S['PlanViewSummary'];
export type PlanViewCreate = S['PlanViewIn'];
export type PlanViewChange = S['PlanViewPatch'];
export type PlanPeople = S['MemberCandidates'];
export type PublicPlan = S['PublicPlanOut'];

export const planViewKeys = {
  // Under the tickets prefix so ticket changes anywhere refresh the progress.
  table: (projects: string[]) => ['tickets', 'planning-table', projects.join(',')] as const,
  view: (id: string) => ['tickets', 'planning-view', id] as const,
  list: ['planning-views'] as const,
  people: ['planning-people'] as const,
  public: (token: string) => ['planning-public', token] as const,
};

/** A row per project; none means every project you can see. */
export async function fetchPlanTable(projects: string[]): Promise<PlanRow[]> {
  const query = { projects: projects.length ? projects.join(',') : undefined };
  return unwrap(await api.GET('/api/v1/planning/table', { params: { query } })).rows;
}

export async function fetchPlanViews(): Promise<PlanViewSummary[]> {
  return unwrap(await api.GET('/api/v1/planning/views')).items;
}

const path = (view_id: string) => ({ params: { path: { view_id } } });

export async function fetchPlanView(id: string): Promise<PlanView> {
  return unwrap(await api.GET('/api/v1/planning/views/{view_id}', path(id)));
}

export async function createPlanView(body: PlanViewCreate): Promise<PlanView> {
  return unwrap(await api.POST('/api/v1/planning/views', { body }));
}

export async function changePlanView(id: string, body: PlanViewChange): Promise<PlanView> {
  return unwrap(await api.PATCH('/api/v1/planning/views/{view_id}', { ...path(id), body }));
}

export async function deletePlanView(id: string): Promise<void> {
  unwrap(await api.DELETE('/api/v1/planning/views/{view_id}', path(id)));
}

/** The people and groups of your projects, to pick who leads one or who sees a view. */
export async function fetchPlanPeople(): Promise<PlanPeople> {
  return unwrap(await api.GET('/api/v1/planning/people'));
}

/** Everyone who sees the view, all at once: whoever isn't here stops seeing it. */
export async function sharePlanView(id: string, shares: PlanView['shared_with']) {
  const of = (kind: 'user' | 'group') =>
    shares.filter((s) => s.kind === kind).map(({ name, can_edit }) => ({ name, can_edit }));
  const body = { people: of('user'), groups: of('group') };
  return unwrap(await api.PUT('/api/v1/planning/views/{view_id}/shares', { ...path(id), body }));
}

export async function publishPlanView(id: string): Promise<PlanView> {
  return unwrap(await api.POST('/api/v1/planning/views/{view_id}/link', path(id)));
}

export async function unpublishPlanView(id: string): Promise<PlanView> {
  return unwrap(await api.DELETE('/api/v1/planning/views/{view_id}/link', path(id)));
}

/** A view by its public link, without an account. */
export async function fetchPublicPlan(token: string): Promise<PublicPlan> {
  return unwrap(await api.GET('/api/v1/planning/pub/{token}', { params: { path: { token } } }));
}
