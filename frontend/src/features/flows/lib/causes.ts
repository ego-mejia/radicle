import type { TFunction } from 'i18next';
import type { FlowCause } from '../../../services/api/flowRuns';
import type { FlowTrigger } from '../../../services/api/flowTriggers';

/** What starts a flow, as the panel offers it. */
export const WAYS = ['manual', 'schedule', 'github'] as const;
export type Way = (typeof WAYS)[number];

export const EVENTS = [
  'github.push',
  'github.pr_opened',
  'github.pr_closed',
  'github.issue_opened',
] as const;
export const EVERY = ['day', 'weekday', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

export const wayOf = (kind: string): Way =>
  kind === 'manual' || kind === 'schedule' ? kind : 'github';

/** "Push a main", "PR abierto #548", "Cada lunes, 9:00": what started a run, or will. */
export function causeText(t: TFunction, cause: FlowCause | FlowTrigger): string {
  if (cause.kind === 'manual') return t('flows.start.way.manual');
  if (cause.kind === 'schedule')
    return t('flows.start.scheduled', {
      every: t(`flows.start.every.${cause.every}`),
      at: cause.at?.replace(/^0/, ''),
    });
  if (cause.kind === 'github.push')
    return cause.branch
      ? t('flows.start.pushTo', { branch: cause.branch })
      : t('flows.start.event.push');
  const event = t(`flows.start.event.${cause.kind.replace('github.', '')}`);
  return 'number' in cause && cause.number ? `${event} #${cause.number}` : event;
}
