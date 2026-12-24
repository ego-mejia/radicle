// The plan of a milestone (RAD-212): a Docs page a person validates and their Claude runs.

import { api, unwrap } from './client';
import type { components } from './schema';

export type MilestonePlan = components['schemas']['MilestonePlanOut'];
export type NewMilestonePlan = components['schemas']['MilestonePlanIn'];

const BASE = '/api/v1/folio/plans/{project}/{milestone}';
const at = (project: string, milestone: string) => ({ path: { project, milestone } });

export const planKeys = {
  one: (project: string, milestone: string) => ['folio', 'plans', project, milestone] as const,
  prompt: (project: string, milestone: string, language: string) =>
    ['folio', 'plans', project, milestone, 'prompt', language] as const,
};

export async function fetchMilestonePlan(project: string, milestone: string) {
  return unwrap(await api.GET(BASE, { params: at(project, milestone) }));
}

/** Without `content_md`, a new one with its headings. */
export async function writeMilestonePlan(
  project: string,
  milestone: string,
  body: NewMilestonePlan,
) {
  return unwrap(await api.PUT(BASE, { params: at(project, milestone), body }));
}

/** A page that already exists becomes the plan. */
export async function tiePlan(project: string, milestone: string, node_id: string) {
  const params = at(project, milestone);
  return unwrap(await api.PUT(`${BASE}/page`, { params, body: { node_id } }));
}

/** The page stays in Docs. */
export async function untiePlan(project: string, milestone: string) {
  unwrap(await api.DELETE(`${BASE}/page`, { params: at(project, milestone) }));
}

export async function validatePlan(project: string, milestone: string) {
  return unwrap(await api.POST(`${BASE}/validate`, { params: at(project, milestone), body: {} }));
}

/** The validated plan and the tickets left, to paste in your own Claude or Codex. */
export async function fetchPlanPrompt(project: string, milestone: string, language: string) {
  const query = { language: language.startsWith('es') ? ('es' as const) : ('en' as const) };
  const params = { ...at(project, milestone), query };
  return unwrap(await api.GET(`${BASE}/prompt`, { params })).prompt;
}
