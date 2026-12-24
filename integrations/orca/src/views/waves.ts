import type { BranchRow, Load, Milestone, Wave, Waves, WaveTicket } from '../protocol';
import { html, type Html } from '../ui/html';
import { t } from '../ui/i18n';
import { icon } from '../ui/icons';
import { day, duration, statusIcon } from '../ui/pieces';
import { pieces, ready, rowState } from './branches';

/** A milestone in waves: what runs at the same time and what waits. */

/** The branches of each ticket, when the project on screen has them. */
type Rows = Map<string, BranchRow>;
const NONE: Rows = new Map();

const isDone = ({ load }: Wave): boolean => load.done === load.tickets;

function progress({ done, tickets }: Load): Html {
  const percent = tickets ? Math.round((done / tickets) * 100) : 0;
  return html`<div class="bar" role="img" aria-label="${percent}%">
    <i style="width:${percent}%"></i>
  </div>`;
}

/** How far the milestone is, how long it takes and for when it is. */
export function summary({ total }: Waves, milestone?: Milestone): Html {
  return html`<div class="summary">
    <p>
      <b>${t('waves.done', { done: total.done, total: total.tickets })}</b>
      ${t('waves.doneTickets')}
    </p>
    ${progress(total)}
    <p class="foot">
      <span>${duration(total)}</span
      >${milestone?.target && html`<span>${t('waves.target', { day: day(milestone.target) })}</span>`}
    </p>
  </div>`;
}

/** What a wave says of itself next to its name. */
export function waveState(wave: Wave): string {
  const { done, tickets } = wave.load;
  if (isDone(wave)) return t('waves.full');
  if (done) return t('waves.done', { done, total: tickets });
  return wave.current ? t('category.in_progress') : t('waves.tickets', { count: tickets });
}

export function waveTicket({ key, title, status, ...load }: WaveTicket, rows = NONE): Html {
  const row = status.category === 'done' ? undefined : rows.get(key);
  const waits = load.waitsFor.length
    ? ` · ${t('ticket.waitsFor')} ${load.waitsFor.join(', ')}`
    : '';
  const minutes = load.minutes === null ? '' : t('time.minutes', { minutes: load.minutes });
  return html`<button
    class="wave-ticket"
    data-a="ticket"
    data-key="${key}"
    data-focus="ticket-${key}"
    title="${title}${waits}"
  >
    ${statusIcon(status.category)}<span class="name">${title}</span
    ><span class="meta"
      ><span class="mono">${key}</span><span>${row ? rowState(row) : minutes}</span></span
    >${row && pieces(row)}
  </button>`;
}

/** Names a wave among those of every milestone. */
export const waveId = ({ project, milestone }: Waves, { number }: Wave): string =>
  `wave ${project} ${milestone} ${number}`;

/** The waves one under the other, each opening its tickets. */
export function timeline(milestone: Waves, isOpen: (wave: Wave) => boolean, rows = NONE): Html {
  return html`${milestone.waves.map((wave) => {
    const open = isOpen(wave);
    const id = waveId(milestone, wave);
    const kind = isDone(wave) ? 'full' : wave.current ? 'current' : '';
    return html`<section class="wave ${kind}">
      <span class="dot">${kind === 'full' && icon('check', 'xs')}</span>
      <button
        class="group"
        data-a="wave"
        data-name="${id}"
        data-focus="${id}"
        aria-expanded="${String(open)}"
      >
        <b>${t('waves.wave', { wave: wave.number })}</b
        ><span class="count">${waveState(wave)}</span>${icon('chevron', 'xs')}
      </button>
      ${open && html`<div class="wave-tickets">${wave.tickets.map((ticket) => waveTicket(ticket, rows))}</div>`}
    </section>`;
  })}`;
}

/** Side by side, for the wide tab of the board. */
export function columns({ waves }: Waves, rows = NONE): Html {
  return html`<div class="columns">
    ${waves.map(
      (wave) =>
        html`<section class="${wave.current ? 'current' : ''}">
          <h2>${t('waves.wave', { wave: wave.number })}<span>${waveState(wave)}</span></h2>
          ${wave.tickets.map((ticket) => waveTicket(ticket, rows))}
        </section>`,
    )}
  </div>`;
}

/** Above these, the name of a wave does not fit under its blocks. */
const NAMED = 5;

/** The whole milestone at a glance: a block per ticket, as tall as its work and as full as it is. */
export function blocks({ total, waves, milestone }: Waves, rows = NONE): Html {
  const block = (ticket: WaveTicket) => {
    const { key, title, status } = ticket;
    const row = status.category === 'in_progress' ? rows.get(key) : undefined;
    const height = Math.floor(weight(ticket) * unit);
    return html`<i
      class="${row ? 'some' : status.category}"
      style="height:${height}px"
      title="${key} ${title} · ${status.name}"
      >${row && html`<b style="width:${Math.round(ready(row) * 100)}%"></b>`}</i
    >`;
  };
  const weight = (ticket: WaveTicket) => ticket.minutes ?? ticket.hours ?? 10;
  // Pixels for each unit of work: the fullest wave fits with the gaps between its blocks.
  const unit = Math.min(
    ...waves.map(({ tickets }) => {
      const work = tickets.reduce((sum, ticket) => sum + weight(ticket), 0);
      return Math.max(20, 76 - 2 * tickets.length) / Math.max(1, work);
    }),
  );
  const current = waves.find((wave) => wave.current);
  return html`<p class="line">
      <span
        ><b>${t('waves.done', { done: total.done, total: total.tickets })}</b>
        ${t('waves.doneTickets')}</span
      ><span class="cut" title="${milestone}"
        >${current ? t('waves.now', { wave: current.number }) : milestone}</span
      >
    </p>
    <div class="blocks">
      ${waves.map(
        (wave) =>
          html`<div class="${wave.current ? 'current' : ''}">
            ${wave.tickets.map(block)}
            <small
              >${waves.length > NAMED ? wave.number : t('waves.wave', { wave: wave.number })}</small
            >
          </div>`,
      )}
    </div>`;
}
