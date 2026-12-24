import type { Source } from '../board/model';
import type { TicketDetail, TicketRef } from '../protocol';
import { html, type Html, type Piece } from '../ui/html';
import { t } from '../ui/i18n';
import { icon } from '../ui/icons';
import { duration, priorityBars, projectSquare, statusIcon, ticketLink } from '../ui/pieces';

const line = (name: string, ...value: Piece[]): Html =>
  html`<dt>${name}</dt>
    <dd>${value}</dd>`;

const list = (name: string, tickets: TicketRef[]): Piece =>
  tickets.length > 0 &&
  html`<h3>${name}</h3>
    ${tickets.map(ticketLink)}`;

function checklist({ checklist: steps }: TicketDetail): Piece {
  if (!steps.length) return null;
  const done = steps.filter((step) => step.checked).length;
  return html`<h3>
      ${t('ticket.checklist')}<span>${t('ticket.steps', { done, total: steps.length })}</span>
    </h3>
    <ul class="steps">
      ${steps.map((step) => html`<li class="${step.checked ? 'on' : ''}"><i>${step.checked && icon('check', 'xs')}</i>${step.text}</li>`)}
    </ul>`;
}

const mapButton = (ticket: string): Html => {
  const source: Source = { kind: 'map', ticket };
  return html`<button class="btn sm" data-a="wide" data-source="${JSON.stringify(source)}">
    ${icon('map')}${t('board.map')}
  </button>`;
};

export function ticketBody(ticket: TicketDetail): Html {
  const time = duration(ticket);
  const { key, wave } = ticket;
  return html`<span class="mono mut">${key}</span>
    <h2>${ticket.title}</h2>
    <div class="acts">
      <button class="btn lime" data-a="work" data-key="${key}">
        ${icon('chat')}${t('ticket.work')}
      </button>
      <button class="btn" data-a="open" data-path="/t/${key}">${t('ticket.open')}</button>
    </div>
    <dl class="facts">
      ${line(t('ticket.status'), statusIcon(ticket.status.category), ticket.status.name)}
      ${line(t('ticket.priority'), priorityBars(ticket.priority), t(`priority.${ticket.priority}`))}
      ${line(t('ticket.project'), projectSquare({ key: ticket.project }), ticket.project, ticket.area && ` · ${ticket.area}`)}
      ${ticket.milestone && line(t('ticket.milestone'), ticket.milestone, wave && ` · ${t('ticket.wave', { wave })}`)}
      ${ticket.assignee && line(t('ticket.assignee'), ticket.assignee)}
      ${time && line(t('ticket.time'), time)}
    </dl>
    ${ticket.description && html`<p class="text">${ticket.description}</p>`} ${checklist(ticket)}
    ${list(t('ticket.waitsFor'), ticket.waitsFor)} ${list(t('ticket.unblocks'), ticket.unblocks)}
    ${ticket.waitsFor.length + ticket.unblocks.length > 1 && mapButton(key)}`;
}
