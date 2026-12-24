import { viewTools } from '../board/card';
import type { Answer, TicketDetail } from '../protocol';
import { html, type Html } from '../ui/html';
import { t } from '../ui/i18n';
import { icon } from '../ui/icons';
import { loading, problemBox } from '../ui/pieces';
import { ticketBody } from '../views/ticket';

export function ticketView(ticket: string, answer: Answer<TicketDetail> | undefined): Html {
  return html`<div class="detail">
    <div class="ticket-head">
      <button class="back" data-a="back" id="back">${icon('back')}${t('ticket.back')}</button>
      <span class="grow"></span>${viewTools({ kind: 'ticket', ticket })}
    </div>
    ${!answer ? loading() : answer.ok ? ticketBody(answer.data) : problemBox(answer.problem)}
  </div>`;
}
