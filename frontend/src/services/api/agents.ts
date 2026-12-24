import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];

export type Agent = S['AgentOut'];
export type AgentTask = S['AgentTaskOut'];
export type PromptVersion = S['PromptVersionOut'];
export type EvalCase = S['EvalCaseOut'];
export type AgentChange = S['AgentChangeOut'];

export const agentKeys = {
  all: ['agents'] as const,
  detail: (handle: string) => ['agents', handle] as const,
  tasks: (handle: string) => ['agents', handle, 'tasks'] as const,
  prompts: (handle: string) => ['agents', handle, 'prompts'] as const,
  evals: (handle: string) => ['agents', handle, 'evals'] as const,
  history: (handle: string) => ['agents', handle, 'history'] as const,
};

const path = (handle: string) => ({ params: { path: { handle } } });

export async function fetchAgents(): Promise<Agent[]> {
  return unwrap(await api.GET('/api/v1/agents'));
}

export async function fetchAgent(handle: string): Promise<Agent> {
  return unwrap(await api.GET('/api/v1/agents/{handle}', path(handle)));
}

export async function patchAgent(handle: string, body: S['AgentProfilePatch']): Promise<Agent> {
  return unwrap(await api.PATCH('/api/v1/agents/{handle}', { ...path(handle), body }));
}

/** What changed in the agent and who did it, newest first. */
export async function fetchAgentHistory(handle: string): Promise<AgentChange[]> {
  return unwrap(await api.GET('/api/v1/agents/{handle}/history', path(handle)));
}

export async function fetchAgentTasks(handle: string): Promise<AgentTask[]> {
  return unwrap(await api.GET('/api/v1/agents/{handle}/tasks', path(handle)));
}

export async function addAgentTask(handle: string, body: { trigger: string; action: string }) {
  return unwrap(await api.POST('/api/v1/agents/{handle}/tasks', { ...path(handle), body }));
}

export async function patchAgentTask(
  handle: string,
  id: string,
  body: { trigger?: string; action?: string; enabled?: boolean },
) {
  return unwrap(
    await api.PATCH('/api/v1/agents/{handle}/tasks/{task_id}', {
      params: { path: { handle, task_id: id } },
      body,
    }),
  );
}

export async function deleteAgentTask(handle: string, id: string) {
  const r = await api.DELETE('/api/v1/agents/{handle}/tasks/{task_id}', {
    params: { path: { handle, task_id: id } },
  });
  if (r.error) unwrap(r);
}

export async function fetchPromptVersions(handle: string): Promise<PromptVersion[]> {
  return unwrap(await api.GET('/api/v1/agents/{handle}/prompt-versions', path(handle)));
}

export async function proposePromptVersion(
  handle: string,
  body: { body: string; note?: string },
): Promise<PromptVersion> {
  return unwrap(
    await api.POST('/api/v1/agents/{handle}/prompt-versions', { ...path(handle), body }),
  );
}

export async function decidePromptVersion(
  handle: string,
  number: number,
  verdict: 'approve' | 'reject',
): Promise<PromptVersion> {
  const params = { params: { path: { handle, number } } };
  return unwrap(
    verdict === 'approve'
      ? await api.POST('/api/v1/agents/{handle}/prompt-versions/{number}/approve', params)
      : await api.POST('/api/v1/agents/{handle}/prompt-versions/{number}/reject', params),
  );
}

export async function fetchEvalCases(handle: string): Promise<EvalCase[]> {
  return unwrap(await api.GET('/api/v1/agents/{handle}/eval-cases', path(handle)));
}

export async function addEvalCase(handle: string, body: S['EvalCaseCreate']): Promise<EvalCase> {
  return unwrap(await api.POST('/api/v1/agents/{handle}/eval-cases', { ...path(handle), body }));
}

export async function deleteEvalCase(handle: string, id: string): Promise<void> {
  const r = await api.DELETE('/api/v1/agents/{handle}/eval-cases/{case_id}', {
    params: { path: { handle, case_id: id } },
  });
  if (r.error) unwrap(r);
}
