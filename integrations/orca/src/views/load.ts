import type { Waves, WaveTicket } from '../protocol';
import { html, type Html } from '../ui/html';
import { t } from '../ui/i18n';
import { duration, number } from '../ui/pieces';

/** How long each ticket of a milestone takes: the bar is what is likely, the line the most it
 * should take. Without minutes with agents it draws the hours by hand. */

type Scale = { of: (ticket: WaveTicket) => [likely: number, most: number]; max: number };

function scaleOf({ total, waves }: Waves): Scale {
  const of: Scale['of'] = (ticket) => {
    if (total.minutes === null) return [ticket.hours ?? 0, ticket.hours ?? 0];
    return [ticket.minutes ?? 0, ticket.minutesMax ?? ticket.minutes ?? 0];
  };
  return {
    of,
    max: Math.max(1, ...waves.flatMap((w) => w.tickets.map((ticket) => of(ticket)[1]))),
  };
}

const longestFirst = (tickets: WaveTicket[], { of }: Scale): WaveTicket[] =>
  [...tickets].sort((a, b) => of(b)[0] - of(a)[0]);

function bar(ticket: WaveTicket, { of, max }: Scale): Html {
  const [likely, most] = of(ticket);
  const [width, reach] = [(likely / max) * 100, ((most - likely) / max) * 100];
  return html`<span class="measure"
    ><b style="width:${width}%"></b
    >${reach > 0 && html`<u style="left:${width}%;width:${reach}%"></u>`}</span
  >`;
}

/** The time of a ticket in few characters. */
function short(ticket: WaveTicket, inMinutes: boolean): string {
  const known = inMinutes ? ticket.minutes : ticket.hours;
  if (known === null) return t('load.unknown');
  if (!inMinutes) return `${number(known)} h`;
  return t('load.range', { from: known, to: ticket.minutesMax ?? known });
}

export function loadSmall(milestone: Waves): Html {
  const scale = scaleOf(milestone);
  const wave = milestone.waves.find((w) => w.current) ?? milestone.waves[0];
  if (!wave) return html`<p class="line">${t('waves.empty')}</p>`;
  const inMinutes = milestone.total.minutes !== null;
  const rows = longestFirst(wave.tickets, scale).slice(0, 6);
  return html`<p class="line">
      <span><b>${t('waves.wave', { wave: wave.number })}</b></span
      ><span>${duration(wave.load)}</span>
    </p>
    ${rows.map(
      (ticket) =>
        html`<div class="load-row" title="${ticket.title}">
          <span class="mono mut">${ticket.key}</span>${bar(ticket, scale)}<span class="mut"
            >${short(ticket, inMinutes)}</span
          >
        </div>`,
    )}`;
}

export function loadLarge(milestone: Waves, asTable: boolean): Html {
  const scale = scaleOf(milestone);
  const inMinutes = milestone.total.minutes !== null;
  const tools = html`<div class="hint">
    <span>${t(inMinutes ? 'load.hint' : 'load.hintHours')}</span>
    <button class="btn sm" data-a="table" data-focus="table" aria-pressed="${String(asTable)}">
      ${t(asTable ? 'load.bars' : 'load.table')}
    </button>
  </div>`;
  if (asTable) {
    return html`${tools}
      <table>
        <thead>
          <tr>
            <th>${t('load.wave')}</th>
            <th>${t('load.ticket')}</th>
            <th>${t('load.title')}</th>
            <th class="num">${t('load.hours')}</th>
            <th class="num">${t('load.likely')}</th>
            <th class="num">${t('load.most')}</th>
          </tr>
        </thead>
        <tbody>
          ${milestone.waves.map((wave) =>
            wave.tickets.map(
              (ticket) =>
                html`<tr>
                  <td>${wave.number}</td>
                  <td class="mono">${ticket.key}</td>
                  <td>${ticket.title}</td>
                  <td class="num">${ticket.hours}</td>
                  <td class="num">${ticket.minutes}</td>
                  <td class="num">${ticket.minutesMax}</td>
                </tr>`,
            ),
          )}
        </tbody>
      </table>`;
  }
  return html`${tools}
  ${milestone.waves.map(
    (wave) =>
      html`<section class="load">
        <h2>${t('waves.wave', { wave: wave.number })}<span>${duration(wave.load)}</span></h2>
        ${longestFirst(wave.tickets, scale).map(
          (ticket) =>
            html`<button
              class="load-line"
              data-a="ticket"
              data-key="${ticket.key}"
              data-focus="ticket-${ticket.key}"
            >
              <span class="mono mut">${ticket.key}</span
              ><span class="cut">${ticket.title}</span>${bar(ticket, scale)}<span class="mut"
                >${short(ticket, inMinutes)}</span
              >
            </button>`,
        )}
      </section>`,
  )}`;
}
