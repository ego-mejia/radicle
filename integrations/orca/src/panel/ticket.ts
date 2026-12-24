import type { Answer, TicketDetail } from '../protocol';
import { html, type Html } from '../ui/html';
import { t } from '../ui/i18n';
import { icon } from '../ui/icons';
import { loading, problemBox } from '../ui/pieces';
import { ticketBody } from '../views/ticket';

export function ticketView(answer: Answer<TicketDetail> | undefined): Html {
  return html`<div class="detail">
    <button class="back" data-a="back" id="back">${icon('back')}${t('ticket.back')}</button>
    ${!answer ? loading() : answer.ok ? ticketBody(answer.data) : problemBox(answer.problem)}
  </div>`;
}
