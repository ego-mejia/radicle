import type { PlanRow, PlanView, PlanViewCreate } from '../../../services/api/planningViews';

export type Column = PlanView['columns'][number];
export type State = PlanRow['state'];
export const COLUMNS: Column[] = ['lead', 'start', 'end', 'progress', 'state', 'next'];
export const STATES: State[] = ['on_track', 'at_risk', 'no_forecast', 'done', 'no_milestones'];

export type Lead = { handle: string; display_name: string; kind: PlanLeadKind };
type PlanLeadKind = NonNullable<PlanRow['lead']>['kind'];

/** Turns `value` on or off in `list`, in the order of `all`. */
export function toggled<T>(list: T[], value: T, all: readonly T[]): T[] {
  return all.filter((v) => (v === value ? !list.includes(v) : list.includes(v)));
}

/** The view's projects after a click on the project chips: the ones it had keep their
 * place and the new ones go last. */
export function reorder(current: string[], next: string[]): string[] {
  return [
    ...current.filter((key) => next.includes(key)),
    ...next.filter((key) => !current.includes(key)),
  ];
}

/** What someone typed in a view, to save a copy of it: the calculated dates stay calculated. */
export function typedRows(view: PlanView | undefined): PlanViewCreate['rows'] {
  if (!view) return undefined;
  const typed = view.rows.map((r) => [
    r.project_key,
    {
      ...Object.fromEntries(r.typed.map((field) => [field, r[field]])),
      ...(r.lead && { lead: r.lead.handle }),
    },
  ]);
  return Object.fromEntries(typed);
}
