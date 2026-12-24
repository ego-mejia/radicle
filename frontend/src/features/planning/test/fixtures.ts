import type { MilestoneWaves, PlannedTicket } from '../../../services/api/milestoneWaves';
import type { PlanRow, PlanView } from '../../../services/api/planningViews';
import { projectTones } from '../lib/projects';

/** The colors of the projects in these tests. */
export const TONES = projectTones([
  { key: 'RAD', color: 'blue' },
  { key: 'VG', color: 'orange' },
]);

export const project = (key: string, name: string) => ({
  key,
  name,
  color: TONES.get(key) ?? 'lime',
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

export const planned = (key: string, more: Partial<PlannedTicket> = {}): PlannedTicket => ({
  key,
  title: `Ticket ${key}`,
  type: 'task',
  status: { name: 'To Do', category: 'todo' },
  assignee: null,
  hours: null,
  minutes: null,
  minutes_max: null,
  moved: false,
  blocked_by: [],
  early: [],
  flow: null,
  version: 3,
  ...more,
});

/** A milestone with these tickets, wave by wave, and an arrow for each one that waits. */
export function wavesOfPlan(waves: PlannedTicket[][]): MilestoneWaves {
  const load = (tickets: PlannedTicket[]) => ({
    tickets: tickets.length,
    done: tickets.filter((t) => t.status.category === 'done').length,
    hours: 0,
    minutes: null,
    minutes_max: null,
    without_minutes: tickets.length,
  });
  return {
    project: 'PA',
    milestone: 'V1',
    current: 1,
    total: load(waves.flat()),
    waves: waves.map((tickets, i) => ({
      wave: i + 1,
      current: i === 0,
      load: load(tickets),
      tickets,
    })),
    links: waves
      .flat()
      .flatMap((t) =>
        t.blocked_by.map((source) => ({ id: `${source}-${t.key}`, source, target: t.key })),
      ),
    blocks: [],
  };
}
