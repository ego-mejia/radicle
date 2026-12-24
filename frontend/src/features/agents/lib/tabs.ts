import type { Agent } from '../../../services/api/agents';

export const AGENT_TABS = [
  'prompt',
  'skills',
  'permissions',
  'tasks',
  'tickets',
  'history',
] as const;
/** What an agent that comes with Radicle does, with your data; only some have it. */
export type AgentTab = (typeof AGENT_TABS)[number] | 'work';

/** Atlas works on spaces of Docs and Pluma on every text: neither asks for a project. */
export const OF_NO_PROJECT: readonly string[] = ['atlas', 'pluma'];

const WITH_WORK: readonly string[] = ['rayo', 'lupa', 'atlas', 'pluma', 'pixel'];

/** The tabs of an agent's page; the first one opens by default. An agent that comes with
 * Radicle keeps its handle, so the handle says which one it is. */
export const tabsOf = (agent: Pick<Agent, 'builtin' | 'handle'>): AgentTab[] =>
  agent.builtin && WITH_WORK.includes(agent.handle) ? ['work', ...AGENT_TABS] : [...AGENT_TABS];

export const agentTab = (value: unknown): AgentTab | undefined =>
  value === 'work' || AGENT_TABS.includes(value as (typeof AGENT_TABS)[number])
    ? (value as AgentTab)
    : undefined;
