export type FlowSearch = {
  project?: string;
  /** The ticket to see going through the flow, instead of the editor (RAD-201). */
  ticket?: string;
  /** Which of its runs; the last one without it. */
  run?: string;
  tab?: 'runs';
  /** The milestone whose canvas it was opened from (RAD-199). */
  map?: string;
};

const str = (value: unknown) => (typeof value === 'string' && value ? value : undefined);

/** What a flow's address keeps. */
export function flowSearch(search: Record<string, unknown>): FlowSearch {
  return {
    project: str(search.project),
    ticket: str(search.ticket),
    run: str(search.run),
    tab: search.tab === 'runs' ? 'runs' : undefined,
    map: str(search.map),
  };
}
