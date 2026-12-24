import { assert, beforeEach, test } from 'orca/testing';
import type { Status, TicketDetail, Waves, WaveTicket } from '../protocol';
import { setLocale } from '../ui/i18n';
import { loadLarge, loadSmall } from './load';
import { ticketMap } from './map';

const todo: Status = { name: 'To Do', category: 'todo' };
const done: Status = { name: 'Done', category: 'done' };
const ref = (n: number, status = todo) => ({ key: `PA-${n}`, title: `Ticket ${n}`, status });
const ticket = (n: number, minutes: number | null, hours: number | null = 4): WaveTicket => ({
  ...ref(n),
  hours,
  minutes,
  minutesMax: minutes && minutes * 2,
  waitsFor: [],
});
const waves = (tickets: WaveTicket[], minutes: number | null): Waves => {
  const load = { tickets: tickets.length, done: 0, hours: 8, minutes, minutesMax: minutes };
  return {
    project: 'PA',
    milestone: 'V2',
    total: load,
    waves: [{ number: 1, current: true, load, tickets }],
  };
};
const DETAIL: TicketDetail = {
  ...ref(5),
  priority: 'high',
  area: 'Pagos',
  blocked: false,
  project: 'PA',
  milestone: null,
  wave: null,
  assignee: null,
  hours: null,
  minutes: null,
  minutesMax: null,
  description: '',
  checklist: [],
  waitsFor: [ref(1, done), ref(2)],
  unblocks: [ref(9)],
};
const count = (text: string, piece: string) => text.split(piece).length - 1;

beforeEach(() => setLocale('es'));

test('measures every ticket against the longest, which goes first', () => {
  const milestone = waves([ticket(1, 10), ticket(2, 40), ticket(3, null)], 40);
  const { text } = loadLarge(milestone, false);
  assert.ok(text.indexOf('PA-2') < text.indexOf('PA-1'));
  assert.match(text, /PA-2<.*?width:50%.*?left:50%;width:50%.*?40 a 80 min/s);
  assert.match(text, /PA-3<.*?sin estimar/s);
  assert.match(loadSmall(milestone).text, /Ola 1.*PA-2.*PA-1/s);
});

test('without minutes with agents draws the hours by hand', () => {
  const { text } = loadLarge(waves([ticket(1, null, 1.5), ticket(2, null, 3)], null), false);
  assert.match(text, /Horas a mano.*PA-2.*width:100%.*3 h.*PA-1.*width:50%.*1\.5 h/s);
});

test('the same numbers can be read as a table', () => {
  const { text } = loadLarge(waves([ticket(1, 10)], 10), true);
  assert.match(text, /aria-pressed="true"/);
  assert.match(
    text,
    /<td>1<\/td>.*PA-1.*<td class="num">4<.*<td class="num">10<.*<td class="num">20</s,
  );
});

test('the map goes from what a ticket waits for to what it unblocks', () => {
  const { text } = ticketMap(DETAIL, true);
  assert.match(text, /aria-label="PA-5\. Espera a: PA-1, PA-2\. Destraba: PA-9"/);
  assert.equal(count(text, 'role="button"'), 3);
  assert.equal(count(text, 'class="ok"'), 2);
  const crowded = { ...DETAIL, waitsFor: Array.from({ length: 8 }, (_, n) => ref(n + 10)) };
  const less = ticketMap(crowded, false).text;
  assert.match(less, /Hay 3 más en Radicle/);
  assert.equal(count(less, 'role="button"'), 0);
});
