import { assert, beforeEach, test } from 'orca/testing';
import type { Ticket, TicketDetail, TicketGroup } from '../protocol';
import { setLocale } from '../ui/i18n';
import { connectView, offlineView } from './connect';
import { keep, restore, type State } from './state';
import { ticketView } from './ticket';
import { ticketList, ticketTools } from './tickets';

const TICKET: Ticket = {
  key: 'PA-1',
  title: 'Cobro <con> tarjeta',
  status: { name: 'To Do', category: 'todo' },
  priority: 'high',
  area: 'Backend',
  blocked: true,
};
const GROUPS: TicketGroup[] = [
  { category: 'in_progress', total: 0, items: [] },
  { category: 'todo', total: 1040, items: [TICKET] },
  { category: 'done', total: 1, items: [{ ...TICKET, key: 'PA-2' }] },
];
const state = (changes: Partial<State> = {}): State => ({
  ...restore({ getItem: () => null }),
  ...changes,
});

beforeEach(() => setLocale('es'));

test('lists tickets by category, with done closed until someone opens it', () => {
  const { text } = ticketList(state(), { ok: true, data: GROUPS });
  assert.match(text, /Cobro &lt;con&gt; tarjeta/);
  assert.match(text, /Bloqueado/);
  assert.match(text, /1 de 1,040\. Ver todos en Radicle/);
  assert.ok(!/En curso/.test(text));
  assert.match(text, /Hechos/);
  assert.ok(!/PA-2/.test(text));

  assert.match(ticketList(state({ closed: {} }), { ok: true, data: GROUPS }).text, /PA-2/);
  assert.match(ticketList(state({ filter: 'mine' }), { ok: true, data: GROUPS }).text, /PA-2/);
});

test('says when nothing matches, when it is loading and what went wrong', () => {
  const none = { ok: true as const, data: [] };
  assert.match(ticketList(state({ text: 'x' }), none).text, /Quitar filtros/);
  assert.ok(!/Quitar filtros/.test(ticketList(state(), none).text));
  assert.match(ticketList(state(), undefined).text, /Cargando/);
  const refused = { ok: false as const, problem: { kind: 'refused' as const, detail: '<no>' } };
  assert.match(ticketList(state(), refused).text, /&lt;no&gt;.*Reintentar/s);
});

test('keeps the filter and what was typed', () => {
  const { text } = ticketTools(state({ filter: 'blocked', text: '"pago"' }));
  assert.match(text, /value="&quot;pago&quot;"/);
  assert.match(text, /value="blocked"\s+selected/);
});

test('shows a ticket with its time, its steps and what surrounds it', () => {
  const detail: TicketDetail = {
    ...TICKET,
    project: 'PA',
    milestone: 'V2',
    wave: 2,
    assignee: 'Mónica',
    hours: 12,
    minutes: 35,
    minutesMax: 80,
    description: 'Cobrar.',
    checklist: [
      { text: 'Cobra', checked: true },
      { text: 'Avisa', checked: false },
    ],
    waitsFor: [{ key: 'PA-7', title: 'Modelo', status: { name: 'Done', category: 'done' } }],
    unblocks: [],
  };
  const { text } = ticketView('PA-5', { ok: true, data: detail });
  assert.match(text, /35 min con agentes, hasta 80/);
  assert.match(text, /1 de 2/);
  assert.match(text, /V2 · ola 2/);
  assert.match(text, /Espera a.*data-key="PA-7"/s);
  assert.ok(!/Destraba/.test(text));

  const byHand = { ...detail, minutes: null, minutesMax: null, checklist: [], milestone: null };
  const { text: plain } = ticketView('PA-5', { ok: true, data: byHand });
  assert.match(plain, /12 h a mano/);
  assert.ok(!/Hecho cuando|Milestone/.test(plain));
});

test('asks to connect saying what was wrong, and never writes the token back', () => {
  const url = 'http://127.0.0.1:47800';
  const first = connectView({ problem: { kind: 'disconnected' }, url }).text;
  assert.ok(!/role="alert"/.test(first));
  const again = connectView({ problem: { kind: 'token', url }, url }).text;
  assert.match(again, /role="alert".*Radicle no aceptó el token/s);
  assert.ok(!/id="token"[^>]*value=/.test(again));
  assert.match(offlineView({ kind: 'offline', url }).text, /no responde en http.*Reintentar/s);
});

test('says how to get a token, and offers the browser only for a server', () => {
  const mac = connectView({ problem: null, url: 'http://127.0.0.1:47800' }).text;
  assert.match(mac, /clic en tu nombre y elige Perfil.*Nuevo token.*id="token"/s);
  assert.match(mac, /data-a="profile"\s+hidden/);
  const server = connectView({ problem: null, url: 'https://radicle.example.com' }).text;
  assert.ok(!/data-a="profile"\s+hidden/.test(server));
});

test('remembers where the person was, not what they were looking for', () => {
  const saved = new Map<string, string>();
  const storage = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
  };
  keep(storage, state({ project: 'PA', closed: { todo: true }, text: 'x', ticket: 'PA-1' }));
  const again = restore(storage);
  assert.deepEqual([again.project, again.closed], ['PA', { todo: true }]);
  assert.deepEqual([again.text, again.ticket], ['', null]);
  assert.equal(restore({ getItem: () => '{broken' }).project, null);
});
