import type { Category, Priority, Problem, Project, TicketRef } from '../protocol';
import { html, type Html, type Piece } from './html';
import { currentLocale, t } from './i18n';
import { icon } from './icons';

/** The status by its shape, so color is never the only sign. */
export function statusIcon(category: Category): Html {
  const inside = {
    todo: html`<circle cx="8" cy="8" r="6.2" />`,
    in_progress: html`<circle cx="8" cy="8" r="6.2" /><path
        class="half"
        d="M8 4.6a3.4 3.4 0 0 1 0 6.8z"
      />`,
    done: html`<circle class="full" cx="8" cy="8" r="6.4" /><path
        class="tick"
        d="M5.2 8.2l2 2 3.7-4"
      />`,
  }[category];
  return html`<svg class="status" viewBox="0 0 16 16" aria-hidden="true">${inside}</svg>`;
}

const LEVEL: Record<Priority, number> = { lowest: 0, low: 1, medium: 2, high: 3, highest: 4 };

export function priorityBars(priority: Priority): Html {
  const label = `${t('ticket.priority')}: ${t(`priority.${priority}`)}`;
  const bars = [1, 2, 3, 4].map((n) => html`<i class="${n <= LEVEL[priority] ? 'on' : ''}"></i>`);
  return html`<span class="prio" role="img" aria-label="${label}" title="${label}">${bars}</span>`;
}

/** A project's square. Its color comes from its key, so it is the same everywhere. */
export function projectSquare(project: Pick<Project, 'key'>): Html {
  const hue = [...project.key].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 360, 7);
  return html`<span class="sq" style="--hue:${hue}" aria-hidden="true"
    >${project.key.slice(0, 2)}</span
  >`;
}

export function empty(title: string, help = '', action?: Piece): Html {
  return html`<div class="empty">
    <b>${title}</b>${help}${action ? html`<div>${action}</div>` : ''}
  </div>`;
}

export const loading = (): Html =>
  html`<div class="empty" role="status">
    <span class="spin"></span><span class="vh">${t('loading')}</span>
  </div>`;

/** What went wrong and what to do about it. */
export function problemOf(problem: Problem): { title: string; help: string } {
  switch (problem.kind) {
    case 'offline':
      return { title: t('problem.offline', problem), help: t('problem.offlineHelp') };
    case 'token':
      return { title: t('problem.token'), help: t('problem.tokenHelp') };
    case 'address':
      return { title: t('problem.address'), help: t('problem.addressHelp') };
    case 'older':
      return { title: t('problem.older'), help: t('problem.olderHelp', problem) };
    case 'refused':
      return { title: t('problem.refused'), help: problem.detail };
    case 'disconnected':
      return { title: t('connect.title'), help: t('connect.help') };
  }
}

export function problemBox(problem: Problem): Html {
  const { title, help } = problemOf(problem);
  const retry = html`<button class="btn sm" data-a="refresh">${t('problem.retry')}</button>`;
  return html`<div role="alert">${empty(title, help, retry)}</div>`;
}

/** Another ticket on one line; pressing it opens it. */
export function ticketLink({ key, title, status }: TicketRef): Html {
  return html`<button class="link" data-a="ticket" data-key="${key}" title="${title}">
    ${statusIcon(status.category)}<span class="mono mut">${key}</span
    ><span class="cut">${title}</span>
  </button>`;
}

export function number(value: number): string {
  return value.toLocaleString(currentLocale());
}

/** `2027-02-28` as the reader writes days. A day has no time zone. */
export function day(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(currentLocale(), {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];

/** How long ago something happened, as `2 h ago`. */
export function ago(iso: string, now = Date.now()): string {
  const seconds = Math.max(0, (now - Date.parse(iso)) / 1000);
  const [unit, size] = STEPS.find(([, step]) => seconds >= step) ?? ['minute', 60];
  const format = new Intl.RelativeTimeFormat(currentLocale(), { numeric: 'auto', style: 'short' });
  return format.format(-Math.floor(seconds / size), unit);
}

/** `today, 20:07`, or the day when it was another one. */
export function when(iso: string, now = new Date()): string {
  const at = new Date(iso);
  const time = at.toLocaleTimeString(currentLocale(), { hour: '2-digit', minute: '2-digit' });
  if (at.toDateString() === now.toDateString()) return t('time.today', { time });
  const date = at.toLocaleDateString(currentLocale(), { day: 'numeric', month: 'short' });
  return `${date}, ${time}`;
}

export function duration(load: {
  minutes: number | null;
  minutesMax: number | null;
  hours: number | null;
}): string {
  if (load.minutes !== null) {
    return t('time.likely', { minutes: load.minutes, max: load.minutesMax ?? load.minutes });
  }
  return load.hours ? t('time.hours', { hours: number(load.hours) }) : '';
}
