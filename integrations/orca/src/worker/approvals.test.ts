import { afterEach, assert, mockHost, mountWorker, test } from 'orca/testing';
import type { Decision } from '../protocol';
import * as main from '../worker';
import { fakeRadicle, type FakeRadicle } from './fakeRadicle';

const step = {
  number: 2,
  stage_name: 'Revisión',
  status: 'approval',
  summary: 'Listo para salir',
  assignee: 'claude',
  created_at: '2026-12-20T10:00:00Z',
  started_at: null,
  finished_at: '2026-12-23T10:00:00Z',
};
const ROUTES = {
  'GET /agents': {
    body: [
      { handle: 'claude', display_name: 'Claude', prompts_pending: 1 },
      { handle: 'lupa', display_name: 'Lupa', prompts_pending: 0 },
    ],
  },
  'GET /agents/claude/prompt-versions': {
    body: [
      {
        number: 3,
        status: 'proposed',
        note: 'Más corto',
        proposed_by: 'claude',
        created_at: '2026-12-21T10:00:00Z',
      },
      { number: 2, status: 'approved', note: '', proposed_by: null, created_at: '2026-12-01' },
    ],
  },
  'GET /skills': {
    body: [
      {
        slug: 'notas',
        name: 'Notas',
        latest: {
          number: 1,
          status: 'in_review',
          note: 'Primera',
          created_by: 'claude',
          created_at: '2026-12-22T10:00:00Z',
        },
      },
      { slug: 'vacia', name: 'Vacía', latest: null },
    ],
  },
  'GET /flow-approvals': {
    body: [
      { ticket: 'PA-3', title: 'Cobro', question: null, step },
      {
        ticket: 'PA-4',
        title: 'Resumen',
        question: '¿Con IVA?',
        step: { ...step, status: 'asking', finished_at: null },
      },
    ],
  },
  'GET /folio/me': { body: { role: 'admin' } },
  'GET /folio/submissions': {
    body: {
      items: [
        {
          id: 'abc',
          title: 'Guía de cobros',
          change_note: null,
          submitted_by: 'claude',
          created_at: '2026-12-19T10:00:00Z',
        },
      ],
    },
  },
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

test('gathers what waits for a person, newest first', async () => {
  const worker = await connected(ROUTES);
  const answer = await worker.request('approvals.list');
  assert.ok(answer.ok);
  assert.deepEqual(
    answer.data.map((a) => [a.id, a.title, a.note, a.decide?.kind ?? null]),
    [
      ['flow:PA-3:2', 'PA-3 · Revisión', 'Listo para salir', 'flow'],
      ['skill:notas:1', 'Notas · v1', 'Primera', 'skill'],
      ['prompt:claude:3', 'Claude · v3', 'Más corto', 'prompt'],
      ['flow:PA-4:2', 'PA-4 · Revisión', '¿Con IVA?', null],
      ['docs:abc', 'Guía de cobros', '', null],
    ],
  );
});

test('leaves out what this person may not see, not what failed', async () => {
  const forbidden = { status: 403, body: { detail: 'Not yours.' } };
  let worker = await connected({ ...ROUTES, 'GET /agents': forbidden, 'GET /folio/me': forbidden });
  const answer = await worker.request('approvals.list');
  assert.ok(answer.ok);
  assert.equal(answer.data.length, 3);
  await radicle?.close();

  worker = await connected({ ...ROUTES, 'GET /skills': { text: 'oops' } });
  const broken = await worker.request('approvals.list');
  assert.deepEqual(broken, { ok: false, problem: { kind: 'offline', url: radicle?.url } });
});

test('sends each decision where it goes', async () => {
  const worker = await connected({
    'POST /tickets/PA-3/flow-run/decide': { body: {} },
    'POST /skills/notas/versions/1/approve': { body: {} },
    'POST /agents/claude/prompt-versions/3/reject': {
      status: 403,
      body: { detail: 'Only instance admins can do this.' },
    },
  });
  const flow = { kind: 'flow', ticket: 'PA-3' } as const;
  const skill = { kind: 'skill', slug: 'notas', number: 1 } as const;
  const prompt = { kind: 'prompt', handle: 'claude', number: 3 } as const;
  const decide = (input: Decision) => worker.request('approvals.decide', input);

  assert.deepEqual(await decide({ target: flow, approve: false, note: 'Falta el recibo' }), {
    ok: true,
    data: true,
  });
  assert.deepEqual(radicle?.bodies.at(-1), { approve: false, note: 'Falta el recibo' });
  assert.deepEqual(await decide({ target: skill, approve: true, note: '' }), {
    ok: true,
    data: true,
  });
  assert.deepEqual(await decide({ target: prompt, approve: false, note: '' }), {
    ok: false,
    problem: { kind: 'refused', detail: 'Only instance admins can do this.' },
  });
});

test('the status bar counts what waits for a yes, in the language of the pages', async () => {
  radicle = await fakeRadicle(ROUTES);
  const connection = JSON.stringify({ url: radicle.url, token: 'rdc_good' });
  const host = mockHost({
    secrets: { connection },
    storage: { locale: 'es' },
    results: { 'statusBar.update': { ok: true } },
  });
  const worker = await mountWorker(main, { host });
  const shown = async () => {
    // It is written after the page has its answer.
    await new Promise((resolve) => setTimeout(resolve, 20));
    return host.callsOf('statusBar.update').at(-1) as { visible: boolean; text: string };
  };
  assert.equal((await shown()).visible, false);
  await worker.request('approvals.list');
  assert.deepEqual(await shown(), {
    id: 'approvals',
    visible: true,
    text: '5 por aprobar',
    tooltip: 'Radicle: 5 por aprobar',
  });
  const said = String(await worker.command('approvals'));
  assert.ok(said.startsWith('5 por aprobar: PA-3 · Revisión, Notas · v1'), said);

  await worker.request('session.disconnect');
  assert.equal((await shown()).visible, false);
  assert.equal(await worker.command('approvals'), 'Nada espera tu aprobación');
});
