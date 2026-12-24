import { afterEach, assert, mockHost, mountWorker, test } from 'orca/testing';
import * as main from '../worker';
import { fakeRadicle, type FakeRadicle } from './fakeRadicle';
import { groupQuery, plainText } from './tickets';

const TODO = { name: 'To Do', category: 'todo' };
const DONE = { name: 'Done', category: 'done', color: 'green' };
const TICKET = {
  key: 'PA-1',
  title: 'Cobro con tarjeta',
  status: TODO,
  priority: 'high',
  area: 'Backend',
  blocked: true,
  spent_hours: 3,
};
let radicle: FakeRadicle | undefined;

async function connected(routes: Parameters<typeof fakeRadicle>[0]) {
  radicle = await fakeRadicle(routes);
  const connection = JSON.stringify({ url: radicle.url, token: 'rdc_good' });
  return mountWorker(main, { host: mockHost({ secrets: { connection } }) });
}

afterEach(async () => {
  await radicle?.close();
  radicle = undefined;
});

test('lists every project, the busiest first', async () => {
  const worker = await connected({
    'GET /projects': ({ query }) =>
      query.get('cursor')
        ? { body: { items: [{ key: 'WEB', name: 'Sitio', open_tickets: 9 }], next_cursor: null } }
        : { body: { items: [{ key: 'PA', name: 'Pagos', open_tickets: 2 }], next_cursor: 'c 2' } },
  });
  assert.deepEqual(await worker.request('projects.list'), {
    ok: true,
    data: [
      { key: 'WEB', name: 'Sitio', open: 9 },
      { key: 'PA', name: 'Pagos', open: 2 },
    ],
  });
});

test('groups tickets by category and keeps only what the panel draws', async () => {
  const worker = await connected({
    'GET /tickets': ({ query }) =>
      query.get('q')?.startsWith('category = todo')
        ? { body: { items: [TICKET], total: 40 } }
        : { body: { items: [], total: 0 } },
  });
  const answer = await worker.request('tickets.list', { project: 'PA', filter: 'all', text: '' });
  assert.ok(answer.ok);
  assert.deepEqual(
    answer.data.map((g) => [g.category, g.total, g.items.length]),
    [
      ['in_progress', 0, 0],
      ['todo', 40, 1],
      ['done', 0, 0],
    ],
  );
  assert.deepEqual(answer.data[1]?.items[0], {
    key: 'PA-1',
    title: 'Cobro con tarjeta',
    status: TODO,
    priority: 'high',
    area: 'Backend',
    blocked: true,
  });

  const blocked = await worker.request('tickets.list', {
    project: null,
    filter: 'blocked',
    text: '',
  });
  assert.ok(blocked.ok);
  assert.deepEqual(
    blocked.data.map((g) => g.category),
    ['in_progress', 'todo'],
  );
});

test('writes the query of a group, with what someone typed inside quotes', () => {
  const query = { project: 'PA', filter: 'mine' as const, text: 'pago "urgente"' };
  assert.equal(
    groupQuery(query, 'todo'),
    'category = todo AND project = "PA" AND assignee = currentUser() AND ' +
      '(title ~ "pago \\"urgente\\"" OR text ~ "pago \\"urgente\\"") ' +
      'ORDER BY priority DESC, updated DESC',
  );
  assert.equal(
    groupQuery({ project: null, filter: 'all', text: ' pa-12 ' }, 'done'),
    'category = done AND key = PA-12 ORDER BY priority DESC, updated DESC',
  );
});

test('gives a ticket with what it waits for and what it unblocks', async () => {
  const ref = (key: string | null) => ({ key, title: key && 'Otro', status: key ? DONE : null });
  const worker = await connected({
    'GET /tickets/PA-1': {
      body: {
        ...TICKET,
        project: 'PA',
        milestone: 'V2',
        wave: 2,
        assignee: { display_name: 'Mónica', handle: 'monica' },
        estimate_hours: 12,
        agent_minutes: 35,
        agent_minutes_max: 80,
        description_md: '## Qué\n\nCobrar con **tarjeta**.',
        checklist: [{ index: 0, text: 'Cobra', checked: true, assignee: null }],
        links: [
          { label: 'is blocked by', ticket: ref('PA-2') },
          { label: 'is blocked by', ticket: ref(null) },
          { label: 'blocks', ticket: ref('PA-3') },
          { label: 'relates to', ticket: ref('PA-4') },
        ],
      },
    },
  });
  const answer = await worker.request('ticket.get', { key: 'PA-1' });
  assert.ok(answer.ok);
  const other = { title: 'Otro', status: { name: 'Done', category: 'done' } };
  assert.deepEqual(answer.data.waitsFor, [{ key: 'PA-2', ...other }]);
  assert.deepEqual(answer.data.unblocks, [{ key: 'PA-3', ...other }]);
  assert.deepEqual(answer.data.checklist, [{ text: 'Cobra', checked: true }]);
  assert.equal(answer.data.description, 'Qué\n\nCobrar con tarjeta.');
  assert.equal(answer.data.assignee, 'Mónica');
  assert.equal(answer.data.minutesMax, 80);

  assert.deepEqual(await worker.request('ticket.get', { key: 'PA-9' }), {
    ok: false,
    problem: { kind: 'refused', detail: 'No /tickets/PA-9 here.' },
  });
});

test('turns markdown into a short plain text', () => {
  assert.equal(
    plainText('- [x] uno\n- dos\n\n```js\nx\n```\n\n[Guía](https://example.com) y `código`'),
    '• uno\n• dos\n\nGuía y código',
  );
  assert.ok(plainText('palabra '.repeat(400)).endsWith('palabra…'));
});
