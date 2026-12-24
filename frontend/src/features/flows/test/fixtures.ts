import type { Agent } from '../../../services/api/agents';
import type { FlowCause, FlowStep } from '../../../services/api/flowRuns';
import type { Flow, FlowDetail } from '../../../services/api/flows';
import type { FlowTrigger } from '../../../services/api/flowTriggers';
import type { Definition } from '../lib/definition';
import { fromSteps } from '../lib/starters';

export const WORDS = {
  step: 'Step',
  review: 'Review',
  approval: 'Approval',
  condition: 'Condition',
  repeat: 'Repeat',
  yes: 'Yes',
  no: 'No',
  ready: 'Ready',
  again: 'Again',
  option: 'Option',
};

export const line = (...names: string[]): Definition =>
  fromSteps(
    names.map((name) => ({ name, block: 'step' as const })),
    WORDS,
    { agent: 'agent-backend', role: 'Backend' },
  );

export const agent = (handle: string, display_name: string, role: string): Agent => ({
  handle,
  display_name,
  role,
  builtin: false,
  color: null,
  created_at: '2026-12-01T10:00:00Z',
  department: '',
  is_active: true,
  mcp_tools: null,
  prompt_in_use: null,
  prompts_pending: 0,
  sprout: '',
  tasks_enabled: 0,
});

export const cause = (over: Partial<FlowCause> = {}): FlowCause => ({
  kind: 'manual',
  every: null,
  at: null,
  repo: null,
  branch: null,
  number: null,
  url: null,
  ...over,
});

export const trigger = (over: Partial<FlowTrigger> = {}): FlowTrigger => ({
  kind: 'manual',
  every: null,
  at: null,
  timezone: null,
  repo: null,
  branch: null,
  area: null,
  set_by: null,
  next_run_at: null,
  last_run_at: null,
  problem: null,
  ...over,
});

const version = (number: number, status: 'draft' | 'published') => ({
  number,
  status,
  note: '',
  created_by: 'luis',
  published_by: status === 'published' ? 'luis' : null,
  created_at: '2026-12-20T10:00:00Z',
  published_at: status === 'published' ? '2026-12-20T11:00:00Z' : null,
});

export const flow = (over: Partial<Flow> = {}): Flow => ({
  slug: 'ship',
  name: 'Ship a feature',
  description: '',
  ticket_type: null,
  project: 'PA',
  scope: 'project',
  based_on: null,
  published_version: 1,
  latest: version(2, 'draft'),
  created_by: 'luis',
  updated_at: '2026-12-20T12:00:00.000001Z',
  ...over,
});

export const detail = (definition: Definition, over: Partial<FlowDetail> = {}): FlowDetail => ({
  ...flow(),
  versions: [version(2, 'draft'), version(1, 'published')],
  definition,
  ...over,
});

export const runStep = (
  number: number,
  stage: string,
  status: FlowStep['status'] = 'ready',
  summary = '',
): FlowStep => ({
  number,
  stage,
  stage_name: stage[0]!.toUpperCase() + stage.slice(1),
  gate: 'automatic',
  status,
  assignee: 'agent-backend',
  notice: '',
  outcome: null,
  summary,
  minutes: null,
  tokens: null,
  questions: [],
  decided_by: null,
  decision_note: '',
  created_at: '2026-12-24T09:00:00Z',
  started_at: null,
  finished_at: null,
  decided_at: null,
});
