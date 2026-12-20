export const AGENT_TABS = ['prompt', 'tickets'] as const;
export type AgentTab = (typeof AGENT_TABS)[number];

export const agentTab = (value: unknown): AgentTab | undefined =>
  AGENT_TABS.includes(value as AgentTab) ? (value as AgentTab) : undefined;
