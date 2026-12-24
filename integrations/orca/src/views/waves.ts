import type { Load, Milestone, Wave, Waves, WaveTicket } from '../protocol';
import { html, type Html } from '../ui/html';
import { t } from '../ui/i18n';
import { icon } from '../ui/icons';
import { day, duration, statusIcon } from '../ui/pieces';

/** A milestone in waves: what runs at the same time and what waits. */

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

export function waveTicket({ key, title, status, ...load }: WaveTicket): Html {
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
    ><span class="meta"><span class="mono">${key}</span><span>${minutes}</span></span>
  </button>`;
}

/** Names a wave among those of every milestone. */
export const waveId = ({ project, milestone }: Waves, { number }: Wave): string =>
  `wave ${project} ${milestone} ${number}`;

/** The waves one under the other, each opening its tickets. */
export function timeline(milestone: Waves, isOpen: (wave: Wave) => boolean): Html {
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
      ${open && html`<div class="wave-tickets">${wave.tickets.map(waveTicket)}</div>`}
    </section>`;
  })}`;
}

/** Side by side, for the wide tab of the board. */
export function columns({ waves }: Waves): Html {
  return html`<div class="columns">
    ${waves.map(
      (wave) =>
        html`<section class="${wave.current ? 'current' : ''}">
          <h2>${t('waves.wave', { wave: wave.number })}<span>${waveState(wave)}</span></h2>
          ${wave.tickets.map(waveTicket)}
        </section>`,
    )}
  </div>`;
}

/** The whole milestone at a glance: a block per ticket, as tall as its work. */
export function blocks({ total, waves }: Waves): Html {
  const weight = (ticket: WaveTicket) => ticket.minutes ?? ticket.hours ?? 10;
  const tallest = Math.max(
    1,
    ...waves.map((wave) => wave.tickets.reduce((sum, ticket) => sum + weight(ticket), 0)),
  );
  return html`<p class="line">
      <span
        ><b>${t('waves.done', { done: total.done, total: total.tickets })}</b>
        ${t('waves.doneTickets')}</span
      >
    </p>
    <div class="blocks">
      ${waves.map(
        (wave) =>
          html`<div>
            ${wave.tickets.map((ticket) => html`<i class="${ticket.status.category}" style="height:${Math.round((weight(ticket) / tallest) * 74)}px"></i>`)}
            <small>${wave.number}</small>
          </div>`,
      )}
    </div>`;
}
