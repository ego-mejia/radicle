import type { Agent } from '../../../services/api/agents';
import type { Flow, FlowDetail } from '../../../services/api/flows';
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
