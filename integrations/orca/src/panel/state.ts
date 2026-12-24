import type { Session, TicketFilter } from '../protocol';

export type Section = 'tickets';
export const SECTIONS: Section[] = ['tickets'];

/** What the panel shows. The first group outlives the panel; the rest starts over. */
export type State = {
  section: Section;
  project: string | null;
  closed: Record<string, boolean>;

  session: Session | null;
  filter: TicketFilter;
  text: string;
  ticket: string | null;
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
    closed: saved.closed ?? { done: true },
    session: null,
    filter: 'all',
    text: '',
    ticket: null,
  };
}

export function keep(storage: Pick<Storage, 'setItem'>, state: State): void {
  const { section, project, closed } = state;
  storage.setItem(KEY, JSON.stringify({ section, project, closed }));
}
