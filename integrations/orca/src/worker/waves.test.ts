import { afterEach, assert, mockHost, mountWorker, test } from 'orca/testing';
import * as main from '../worker';
import { fakeRadicle, type FakeRadicle } from './fakeRadicle';
import { place, plannedWave } from './olderWaves';

const page = (items: unknown[]) => ({ body: { items, next_cursor: null } });
const load = { tickets: 1, done: 0, hours: 12, minutes: 35, minutes_max: 80, without_minutes: 0 };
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

test('lists the open milestones of every project', async () => {
  const counts = { todo: 5, in_progress: 1, done: 2 };
  const worker = await connected({
    'GET /projects': page([
      { key: 'PA', name: 'Pagos', open_tickets: 6 },
      { key: 'WEB', name: 'Sitio', open_tickets: 1 },
    ]),
    'GET /projects/PA/milestones': page([{ name: 'V2', target_date: '2027-02-28', counts }]),
    'GET /projects/WEB/milestones': page([]),
  });
  const v2 = { project: 'PA', name: 'V2', target: '2027-02-28', done: 2, total: 8, active: 1 };
  assert.deepEqual(await worker.request('milestones.list', { project: null }), {
    ok: true,
    data: [v2],
  });
  assert.ok(radicle?.calls.includes('GET /projects/PA/milestones?status=open'));
  assert.deepEqual(await worker.request('milestones.list', { project: 'PA' }), {
    ok: true,
    data: [v2],
  });
});

test('gives the waves of a milestone, whatever its name', async () => {
  const ticket = {
    key: 'PA-3',
    title: 'Cobro con tarjeta',
    status: { name: 'In Progress', category: 'in_progress' },
    hours: 12,
    minutes: 35,
    minutes_max: 80,
    blocked_by: ['PA-1'],
    early: [],
    version: 4,
  };
  const worker = await connected({
    'GET /projects/PA/milestones/V2%2Fbeta%201/waves': {
      body: {
        project: 'PA',
        milestone: 'V2/beta 1',
        current: 1,
        total: load,
        waves: [{ wave: 1, current: true, load, tickets: [ticket] }],
        blocks: [{ type: 'waves' }],
      },
    },
  });
  const drawn = { tickets: 1, done: 0, hours: 12, minutes: 35, minutesMax: 80 };
  assert.deepEqual(await worker.request('milestone.waves', { project: 'PA', name: 'V2/beta 1' }), {
    ok: true,
    data: {
      project: 'PA',
      milestone: 'V2/beta 1',
      total: drawn,
      waves: [
        {
          number: 1,
          current: true,
          load: drawn,
          tickets: [
            {
              key: 'PA-3',
              title: 'Cobro con tarjeta',
              status: { name: 'In Progress', category: 'in_progress' },
              hours: 12,
              minutes: 35,
              minutesMax: 80,
              waitsFor: ['PA-1'],
            },
          ],
        },
      ],
    },
  });
});

const older = {
  status: 404,
  body: { detail: 'No API route /api/v1/flow-approvals. See /api/docs.' },
};

/** A ticket as Radicle 0.1.0 gives it. */
const detail = (
  key: string,
  category: string,
  blockers: string[],
  description_md = '',
  tags: string[] = [],
) => ({
  body: {
    key,
    title: `Ticket ${key}`,
    status: { name: category, category },
    description_md,
    tags,
    estimate_hours: 4,
    links: blockers.map((blocker) => ({ label: 'is blocked by', ticket: { key: blocker } })),
  },
});

test('an older Radicle does not know about waves: they come from what blocks what', async () => {
  let asked = '';
  const worker = await connected({
    'GET /projects/PA/milestones/V2/waves': older,
    'GET /projects/PA/milestones/V9/waves': { status: 404, body: { detail: 'No milestone V9.' } },
    'GET /tickets': ({ query }) => {
      asked = query.get('q') ?? '';
      return page([{ key: 'PA-10' }, { key: 'PA-2' }, { key: 'PA-3' }]);
    },
    'GET /tickets/PA-2': detail('PA-2', 'done', ['PA-99'], 'Con agentes: ~20 min (hasta 45)'),
    'GET /tickets/PA-3': detail('PA-3', 'in_progress', ['PA-2'], 'With agents: ~9 min (up to 20)'),
    'GET /tickets/PA-10': detail('PA-10', 'todo', ['PA-2']),
  });
  const answer = await worker.request('milestone.waves', { project: 'PA', name: 'V2' });
  assert.ok(answer.ok);
  assert.equal(asked, 'project = "PA" AND milestone = "V2"');
  const { waves, total } = answer.data;
  assert.deepEqual(
    waves.map(({ number, current, tickets }) => [number, current, tickets.map((t) => t.key)]),
    [
      [1, false, ['PA-2']],
      [2, true, ['PA-3', 'PA-10']],
    ],
  );
  assert.deepEqual(waves[1]?.tickets[0], {
    key: 'PA-3',
    title: 'Ticket PA-3',
    status: { name: 'in_progress', category: 'in_progress' },
    hours: 4,
    minutes: 9,
    minutesMax: 20,
    waitsFor: ['PA-2'],
  });
  assert.deepEqual(
    total,
    { tickets: 3, done: 1, hours: 12, minutes: 29, minutesMax: 65 },
    'a wave takes as long as its longest ticket',
  );
  assert.deepEqual(await worker.request('milestone.waves', { project: 'PA', name: 'V9' }), {
    ok: false,
    problem: { kind: 'refused', detail: 'No milestone V9.' },
  });
});

test('a tag puts a ticket in its planned wave, and the furthest one under way is the current', async () => {
  const worker = await connected({
    'GET /projects/PA/milestones/V2/waves': older,
    'GET /tickets': page(['PA-1', 'PA-2', 'PA-3', 'PA-4', 'PA-5'].map((key) => ({ key }))),
    'GET /tickets/PA-1': detail('PA-1', 'done', []),
    'GET /tickets/PA-2': detail('PA-2', 'in_progress', ['PA-1']),
    'GET /tickets/PA-3': detail('PA-3', 'in_progress', [], '', ['pagos', 'ola-3']),
    'GET /tickets/PA-4': detail('PA-4', 'todo', ['PA-3']),
    'GET /tickets/PA-5': detail('PA-5', 'todo', ['PA-2'], '', ['wave-5']),
  });
  const answer = await worker.request('milestone.waves', { project: 'PA', name: 'V2' });
  assert.ok(answer.ok);
  assert.deepEqual(
    answer.data.waves.map(({ number, current, tickets }) => [
      number,
      current,
      tickets.map((t) => t.key),
    ]),
    [
      [1, false, ['PA-1']],
      [2, false, ['PA-2']],
      [3, true, ['PA-3']],
      [4, false, ['PA-4']],
      [5, false, ['PA-5']],
    ],
  );
  assert.equal(plannedWave(['olas', 'ola-0', 'new-wave-2']), null);
});

test('links that go around in a circle do not hang the waves', () => {
  const waves = place(
    new Map([
      ['A', ['C']],
      ['B', ['A']],
      ['C', ['B']],
      ['D', []],
    ]),
  );
  assert.equal(waves.get('D'), 1);
  assert.equal(waves.size, 4);
  assert.ok([...waves.values()].every((wave) => wave >= 1 && wave <= 4));
});

test('approvals of an older Radicle leave out the ones it does not have', async () => {
  const worker = await connected({
    'GET /agents': { body: [] },
    'GET /skills': { body: [] },
    'GET /flow-approvals': older,
    'GET /folio/me': { body: { role: 'member' } },
  });
  assert.deepEqual(await worker.request('approvals.list'), { ok: true, data: [] });
});
