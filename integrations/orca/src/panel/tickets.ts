import type { Answer, Ticket, TicketFilter, TicketGroup } from '../protocol';
import { html, type Html } from '../ui/html';
import { t } from '../ui/i18n';
import { icon } from '../ui/icons';
import { empty, loading, number, priorityBars, problemBox, statusIcon } from '../ui/pieces';
import type { State } from './state';

const FILTERS: [TicketFilter, () => string][] = [
  ['all', () => t('tickets.all')],
  ['mine', () => t('tickets.mine')],
  ['in_progress', () => t('category.in_progress')],
  ['todo', () => t('category.todo')],
  ['done', () => t('category.done')],
  ['blocked', () => t('tickets.blocked')],
];

export function ticketTools({ filter, text }: State): Html {
  return html`<div class="tools">
    <label class="field"
      >${icon('search')}<span class="vh">${t('tickets.search')}</span
      ><input
        id="q"
        type="search"
        placeholder="${t('tickets.search')}"
        autocomplete="off"
        value="${text}"
      />
    </label>
    <select id="filter" class="select" aria-label="${t('tickets.filter')}">
      ${FILTERS.map(([value, label]) => html`<option value="${value}" ${value === filter && 'selected'}>${label()}</option>`)}
    </select>
  </div>`;
}

function ticketRow({ key, title, status, priority, area, blocked }: Ticket): Html {
  const copy = t('tickets.copy', { key });
  return html`<li class="ticket">
    <button class="main" data-a="ticket" data-key="${key}" data-focus="ticket-${key}">
      ${statusIcon(status.category)}
      <span class="title">${title}</span>
      <span class="meta"
        ><span class="mono">${key}</span>${priorityBars(priority)}${
          blocked &&
          html`<span class="blocked">${icon('lock', 'xs')}${t('tickets.blockedTag')}</span>`
        }${area && html`<span class="cut">${area}</span>`}</span
      >
    </button>
    <button class="copy" data-a="work" data-key="${key}" title="${copy}" aria-label="${copy}">
      ${icon('chat')}
    </button>
  </li>`;
}

function group({ category, total, items }: TicketGroup, open: boolean): Html {
  const id = `group-${category}`;
  return html`<section>
    <button
      class="group"
      data-a="group"
      data-name="${category}"
      data-focus="${id}"
      aria-expanded="${String(open)}"
    >
      ${icon('chevron', 'xs')}${t(`category.${category}`)}<span class="count"
        >${number(total)}</span
      >
    </button>
    ${
      open &&
      html`<ul>
          ${items.map(ticketRow)}
        </ul>
        ${
          total > items.length &&
          html`<button class="more" data-a="all">
            ${t('tickets.more', { shown: items.length, total: number(total) })}
          </button>`
        }`
    }
  </section>`;
}

export function ticketList(state: State, answer: Answer<TicketGroup[]> | undefined): Html {
  if (!answer) return loading();
  if (!answer.ok) return problemBox(answer.problem);
  const groups = answer.data.filter(({ total }) => total > 0);
  const narrowed = state.filter !== 'all' || state.text.trim() !== '';
  if (!groups.length) {
    const clear = html`<button class="btn sm" data-a="clear">${t('tickets.clear')}</button>`;
    return empty(t('tickets.empty'), narrowed ? t('tickets.emptyHelp') : '', narrowed && clear);
  }
  // Someone who filters wants to see what they found.
  return html`${groups.map((g) => group(g, narrowed || !state.closed[g.category]))}`;
}
