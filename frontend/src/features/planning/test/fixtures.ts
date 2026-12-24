import type { PlanRow, PlanView } from '../../../services/api/planningViews';

export const project = (key: string, name: string) => ({
  key,
  name,
  role: 'member',
  archived: false,
});

export const planRow = (key: string, name: string, more: Partial<PlanRow> = {}): PlanRow => ({
  project_key: key,
  project_name: name,
  lead: null,
  start: '2026-12-01',
  end: '2027-01-31',
  typed: [],
  tickets: 4,
  done: 1,
  percent: 25,
  state: 'on_track',
  next_milestone: 'v0.2.0',
  next_date: '2026-12-31',
  ...more,
});

export const planView = (more: Partial<PlanView> = {}): PlanView => ({
  id: 'v1',
  name: 'Plan Q1',
  owner: { handle: 'luis', display_name: 'Luis', kind: 'human' },
  mine: true,
  can_edit: true,
  shared_with: [{ kind: 'group', name: 'diseno', label: 'Diseño', can_edit: false }],
  updated_at: '2026-12-23T10:00:00Z',
  projects: ['RAD', 'VG'],
  columns: ['lead', 'start', 'end', 'progress', 'state', 'next'],
  states: [],
  rows: [planRow('RAD', 'Radicle'), planRow('VG', 'VitaeGap')],
  public_link: null,
  ...more,
});
