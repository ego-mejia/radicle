import { afterEach, assert, mockHost, mountWorker, test } from 'orca/testing';
import * as main from '../worker';
import { fakeRadicle, type FakeRadicle } from './fakeRadicle';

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
  const v2 = { project: 'PA', name: 'V2', target: '2027-02-28', done: 2, total: 8 };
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

test('an older Radicle says it has to be updated, and what it does have still works', async () => {
  const older = {
    status: 404,
    body: { detail: 'No API route /api/v1/flow-approvals. See /api/docs.' },
  };
  const worker = await connected({
    'GET /projects/PA/milestones/V2/waves': older,
    'GET /projects/PA/milestones/V9/waves': { status: 404, body: { detail: 'No milestone V9.' } },
    'GET /agents': { body: [] },
    'GET /skills': { body: [] },
    'GET /flow-approvals': older,
    'GET /folio/me': { body: { role: 'member' } },
  });
  assert.deepEqual(await worker.request('milestone.waves', { project: 'PA', name: 'V2' }), {
    ok: false,
    problem: { kind: 'older', url: radicle?.url },
  });
  assert.deepEqual(await worker.request('milestone.waves', { project: 'PA', name: 'V9' }), {
    ok: false,
    problem: { kind: 'refused', detail: 'No milestone V9.' },
  });
  assert.deepEqual(await worker.request('approvals.list'), { ok: true, data: [] });
});
