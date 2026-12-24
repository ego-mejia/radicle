import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];

export type FlowRun = S['FlowRunOut'];
export type FlowStep = S['FlowStepOut'];
export type FlowApproval = S['FlowApprovalOut'];

export const flowRunKeys = {
  approvals: ['flow-approvals'] as const,
  ticket: (key: string) => ['tickets', key, 'flow-runs'] as const,
};

/** Flow stages waiting for you: reviews, approvals and questions (RAD-114). */
export async function fetchFlowApprovals(): Promise<FlowApproval[]> {
  return unwrap(await api.GET('/api/v1/flow-approvals'));
}

export async function fetchFlowRuns(key: string): Promise<FlowRun[]> {
  return unwrap(await api.GET('/api/v1/tickets/{key}/flow-runs', { params: { path: { key } } }));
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

/** The ticket starts the flow's published version; its first step waits for its agent. */
export async function startFlow(key: string, flow: string): Promise<FlowRun> {
  return unwrap(
    await api.POST('/api/v1/tickets/{key}/flow-runs', {
      params: { path: { key } },
      body: { flow },
    }),
  );
}
