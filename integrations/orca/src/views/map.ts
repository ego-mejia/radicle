import type { TicketDetail, TicketRef } from '../protocol';
import { html, type Html } from '../ui/html';
import { t } from '../ui/i18n';

/** What a ticket waits for, the ticket, and what it unblocks, from left to right. */

const SMALL = { width: 310, box: 78, height: 19, row: 24, shown: 5, name: 0 };
const LARGE = { width: 760, box: 212, height: 36, row: 48, shown: 14, name: 30 };

const cut = (text: string, length: number): string =>
  text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text;

export function ticketMap(ticket: TicketDetail, large: boolean): Html {
  const size = large ? LARGE : SMALL;
  const before = ticket.waitsFor.slice(0, size.shown);
  const after = ticket.unblocks.slice(0, size.shown);
  const height = Math.max(before.length, after.length, 1) * size.row + 4;
  const columns = [1, (size.width - size.box) / 2, size.width - size.box - 1] as const;
  const top = (index: number, count: number) =>
    (height - count * size.row) / 2 + index * size.row + (size.row - size.height) / 2;
  const middle = top(0, 1) + size.height / 2;

  const node = (ref: TicketRef, x: number, y: number, me = false): Html => {
    const kind = me ? 'me' : ref.status.category === 'done' ? 'ok' : '';
    const text = large
      ? html`<text x="${x + 10}" y="${y + 15}" class="name">${cut(ref.title, size.name)}</text>
          <text x="${x + 10}" y="${y + 28}" class="key"
            >${ref.key} · ${cut(ref.status.name, 14)}</text
          >`
      : html`<text x="${x + size.box / 2}" y="${y + 13.5}" text-anchor="middle" class="key"
          >${ref.key}</text
        >`;
    const press =
      large && !me
        ? html`role="button" tabindex="0" data-a="ticket" data-key="${ref.key}"
          aria-label="${ref.key}: ${ref.title}, ${ref.status.name}"`
        : '';
    return html`<g class="${kind}" ${press}>
      <title>${ref.key}: ${ref.title}</title>
      <rect
        x="${x}"
        y="${y}"
        width="${size.box}"
        height="${size.height}"
        rx="${large ? 8 : 5}"
      />${text}
    </g>`;
  };
  const curve = (x1: number, y1: number, x2: number, y2: number, ok = false): Html => {
    const half = (x1 + x2) / 2;
    return html`<path
      class="${ok && 'ok'}"
      d="M${x1} ${y1}C${half} ${y1} ${half} ${y2} ${x2} ${y2}"
    />`;
  };
  const center = (index: number, count: number) => top(index, count) + size.height / 2;
  const [left, mid, right] = columns;
  const hidden = ticket.waitsFor.length + ticket.unblocks.length - before.length - after.length;
  const label = `${ticket.key}. ${t('ticket.waitsFor')}: ${ticket.waitsFor.map((r) => r.key).join(', ') || '0'}. ${t('ticket.unblocks')}: ${ticket.unblocks.map((r) => r.key).join(', ') || '0'}`;

  return html`<svg
      class="map"
      viewBox="0 0 ${size.width} ${height}"
      role="${large ? 'group' : 'img'}"
      aria-label="${label}"
    >
      ${before.map((ref, i) => curve(left + size.box, center(i, before.length), mid, middle, ref.status.category === 'done'))}
      ${after.map((_, i) => curve(mid + size.box, middle, right, center(i, after.length)))}
      ${before.map((ref, i) => node(ref, left, top(i, before.length)))}
      ${node(ticket, mid, top(0, 1), true)}
      ${after.map((ref, i) => node(ref, right, top(i, after.length)))}
    </svg>
    ${hidden > 0 && html`<p class="mut">${t('map.more', { count: hidden })}</p>`}`;
}
