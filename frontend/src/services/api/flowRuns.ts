import type { Definition } from '../../features/flows/lib/definition';
import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];

export type FlowRun = S['FlowRunOut'];
/** A run with the steps as its ticket follows them. */
export type FlowRunDetail = Omit<S['FlowRunDetail'], 'definition'> & { definition: Definition };
export type StageChange = S['StageChange'];
export type FlowStep = S['FlowStepOut'];
export type FlowApproval = S['FlowApprovalOut'];
/** What started a run. */
export type FlowCause = S['FlowCauseOut'];
/** A run in a list. */
export type FlowRunRow = S['FlowRunRow'];

export const flowRunKeys = {
  approvals: ['flow-approvals'] as const,
  ticket: (key: string) => ['tickets', key, 'flow-runs'] as const,
  detail: (key: string, id: string) => ['tickets', key, 'flow-runs', id] as const,
  list: (flow: string, project?: string) => ['flow-runs', project ?? '', flow] as const,
};

/** Flow stages waiting for you: reviews, approvals and questions (RAD-114). */
export async function fetchFlowApprovals(): Promise<FlowApproval[]> {
  return unwrap(await api.GET('/api/v1/flow-approvals'));
}

export async function fetchFlowRuns(key: string): Promise<FlowRun[]> {
  return unwrap(await api.GET('/api/v1/tickets/{key}/flow-runs', { params: { path: { key } } }));
}

export async function fetchFlowRun(id: string): Promise<FlowRunDetail> {
  return unwrap(
    await api.GET('/api/v1/flow-runs/{run_id}', { params: { path: { run_id: id } } }),
  ) as FlowRunDetail;
}

export async function decideFlowStep(key: string, approve: boolean, note = ''): Promise<FlowRun> {
  return unwrap(
    await api.POST('/api/v1/tickets/{key}/flow-run/decide', {
      params: { path: { key } },
      body: { approve, note },
    }),
  );
}

export async function answerFlowQuestion(key: string, answer: string): Promise<FlowRun> {
  return unwrap(
    await api.POST('/api/v1/tickets/{key}/flow-run/answer', {
      params: { path: { key } },
      body: { answer },
    }),
  );
}

/** The ticket starts the flow's published version; its first step waits for its agent.
 * `changes` are for this ticket only, by step. */
export async function startFlow(
  key: string,
  flow: string,
  changes: Record<string, StageChange> = {},
): Promise<FlowRun> {
  return unwrap(
    await api.POST('/api/v1/tickets/{key}/flow-runs', {
      params: { path: { key } },
      body: { flow, changes },
    }),
  );
}

/** The runs of a flow, the newest first. */
export async function fetchFlowRunRows(flow: string, project?: string, cursor?: string) {
  return unwrap(
    await api.GET('/api/v1/flow-runs', { params: { query: { flow, project, cursor, limit: 30 } } }),
  );
}

/** Starts it on a new ticket that says what there is to do (RAD-197). */
export async function runFlowNow(
  flow: string,
  project: string,
  body: S['FlowRunNow'],
): Promise<FlowRun> {
  return unwrap(
    await api.POST('/api/v1/flows/{slug}/run', {
      params: { path: { slug: flow }, query: { project } },
      body,
    }),
  );
}
