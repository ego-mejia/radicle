import { assert, test } from 'orca/testing';
import type { TicketDetail } from '../protocol';
import { setLocale } from '../ui/i18n';
import { createQueries, type Queries } from '../ui/queries';
import { large, small, viewName } from './index';

const DETAIL: TicketDetail = {
  key: 'PA-5',
  title: 'Ticket 5',
  status: { name: 'To Do', category: 'todo' },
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
  checklist: [{ text: 'Cobra', checked: true }],
  waitsFor: [],
  unblocks: [],
};

test('each view asks for what it draws and says when Radicle does not answer', async () => {
  setLocale('es');
  const asked: unknown[] = [];
  let arrived = () => {};
  const next = () => new Promise<void>((resolve) => (arrived = resolve));
  const answers: Record<string, unknown> = {
    'projects.list': { ok: true, data: [{ key: 'PA', name: 'Pagos <b>', open: 3 }] },
    'ticket.get': { ok: true, data: DETAIL },
    'milestone.waves': { ok: false, problem: { kind: 'offline', url: 'http://127.0.0.1:1' } },
  };
  const queries: Queries = createQueries(
    ((name: string, input: unknown) => {
      asked.push([name, input]);
      return Promise.resolve(answers[name]);
    }) as Parameters<typeof createQueries>[0],
    () => arrived(),
  );
  const drawn = async (draw: () => { text: string }) => {
    const change = next();
    assert.match(draw().text, /role="status"/);
    await change;
    return draw().text;
  };
  const load = { kind: 'load', project: 'PA', milestone: 'V2' } as const;
  assert.match(await drawn(() => small({ kind: 'projects' }, queries)), /Pagos &lt;b&gt;/);
  assert.match(
    await drawn(() => small({ kind: 'ticket', ticket: 'PA-5' }, queries)),
    /To Do.*1 de 1.*Ticket 5/s,
  );
  assert.match(large({ kind: 'map', ticket: 'PA-5' }, queries, false).text, /<svg\s+class="map"/);
  assert.match(await drawn(() => large(load, queries, false)), /role="alert".*no responde/s);
  assert.deepEqual(asked, [
    ['projects.list', undefined],
    ['ticket.get', { key: 'PA-5' }],
    ['milestone.waves', { project: 'PA', name: 'V2' }],
  ]);
  assert.equal(viewName({ name: null, source: load }), 'Carga de V2');
  assert.equal(viewName({ name: 'La de hoy', source: load }), 'La de hoy');
});
