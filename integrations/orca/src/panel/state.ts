import type { Session, TicketFilter } from '../protocol';

export const SECTION_ICONS = {
  board: 'board',
  tickets: 'ticket',
  waves: 'waves',
  branches: 'branch',
  approvals: 'checkCircle',
} as const;
export const SECTIONS = ['board', 'tickets', 'waves', 'branches', 'approvals'] as const;
export type Section = (typeof SECTIONS)[number];

/** What the panel shows. The first group outlives the panel; the rest starts over. */
export type State = {
  section: Section;
  project: string | null;
  /** Which milestone the waves are of, as `milestoneId` writes it. */
  milestone: string | null;
  closed: Record<string, boolean>;

  session: Session | null;
  filter: TicketFilter;
  text: string;
  ticket: string | null;
  /** The approval waiting for a second press. */
  deciding: { id: string; approve: boolean } | null;
};

const KEY = 'radicle.panel';

export function restore(storage: Pick<Storage, 'getItem'>): State {
  let saved: Partial<State> = {};
  try {
    saved = (JSON.parse(storage.getItem(KEY) ?? '{}') ?? {}) as Partial<State>;
  } catch {
    // What was kept is not ours any more: start over.
  }
  return {
    section: SECTIONS.find((section) => section === saved.section) ?? 'tickets',
    project: typeof saved.project === 'string' ? saved.project : null,
    milestone: typeof saved.milestone === 'string' ? saved.milestone : null,
    closed: saved.closed ?? { done: true },
    session: null,
    filter: 'all',
    text: '',
    ticket: null,
    deciding: null,
  };
}

export function keep(storage: Pick<Storage, 'setItem'>, state: State): void {
  const { section, project, milestone, closed } = state;
  storage.setItem(KEY, JSON.stringify({ section, project, milestone, closed }));
}
