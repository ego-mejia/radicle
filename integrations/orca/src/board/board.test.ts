import type { JsonValue, StorageApi } from 'orca';
import type { Milestone, Waves, WaveTicket } from '../protocol';
import { assert, test } from 'orca/testing';
import {
  addView,
  CARD,
  changeView,
  layout,
  moveView,
  ordered,
  readBoard,
  removeView,
  type Source,
  type View,
} from './model';
import { fill, mostBlocking, readyBoard } from './ready';
import { createBoard } from './store';

const SOURCES: Source[] = [
  { kind: 'ticket', ticket: 'PA-1' },
  { kind: 'load', project: 'PA', milestone: 'V2' },
  { kind: 'waves', project: 'PA', milestone: 'V2' },
  { kind: 'projects' },
];
const board = (): View[] => SOURCES.reduce<View[]>((all, s) => addView(all, s), []);
const kinds = (views: View[]) => ordered(views).map((view) => view.source.kind);
const idOf = (views: View[], kind: string) =>
  views.find((view) => view.source.kind === kind)?.id ?? '';

test('a new view goes first, and the same view is kept once', () => {
  const views = board();
  assert.deepEqual(kinds(views), ['projects', 'waves', 'load', 'ticket']);
  assert.equal(addView(views, { kind: 'ticket', ticket: 'PA-1' }), views);
  assert.deepEqual(kinds(removeView(views, idOf(views, 'waves'))), ['projects', 'load', 'ticket']);
});

test('pinned views stay on top, and moving never crosses that line', () => {
  let views = board();
  const [load, projects] = [idOf(views, 'load'), idOf(views, 'projects')];
  views = changeView(views, load, { pinned: true });
  assert.deepEqual(kinds(views), ['load', 'projects', 'waves', 'ticket']);
  assert.equal(moveView(views, load, 1), views);
  assert.equal(moveView(views, projects, -1), views);
  assert.deepEqual(kinds(moveView(views, projects, 1)), ['load', 'waves', 'projects', 'ticket']);
});

test('reads what was kept and leaves out what it cannot draw', () => {
  const kept = [
    { source: SOURCES[1], name: 'Hoy', pinned: true, at: { x: 5, y: 6 } },
    { source: { kind: 'waves', project: 'PA' } },
    { source: { kind: 'branches' }, savedAt: '2026-12-24T20:07:00Z' },
    { source: { kind: 'agents', project: 'PA' }, name: 'x' },
    { source: SOURCES[0], name: '', at: { x: 'left' } },
    null,
  ];
  const plain = { name: null, pinned: false, at: null, savedAt: null };
  assert.deepEqual(readBoard(kept), [
    {
      ...plain,
      id: '["load","PA","V2"]',
      source: SOURCES[1],
      name: 'Hoy',
      pinned: true,
      at: { x: 5, y: 6 },
    },
    {
      ...plain,
      id: 'branches',
      source: { kind: 'branches' },
      savedAt: '2026-12-24T20:07:00Z',
    },
    { ...plain, id: '["ticket","PA-1"]', source: SOURCES[0] },
  ]);
  assert.deepEqual(readBoard({ broken: true }), []);
});

test('places views in the shortest column and respects those someone placed', () => {
  const step = CARD.width + CARD.gap;
  const height = () => 100;
  const placed = layout(board(), step * 2 + CARD.edge, height);
  assert.deepEqual(
    ordered(placed).map((view) => view.at),
    [
      { x: 24, y: 24 },
      { x: 24 + step, y: 24 },
      { x: 24, y: 146 },
      { x: 24 + step, y: 146 },
    ],
  );
  const [first, ...rest] = board();
  const mine = [{ ...first!, at: { x: 30, y: 300 } }, ...rest];
  const around = layout(mine, step + CARD.edge, height);
  assert.deepEqual(
    around.map((view) => view.at?.y),
    [300, 422, 544, 666],
  );
  assert.equal(layout(mine, step + CARD.edge, height, true)[0]?.at?.y, 24);
});

function fakeStorage(): StorageApi {
  const data = new Map<string, JsonValue>();
  const listeners: ((change: { key: string }) => void)[] = [];
  const changed = (key: string) => listeners.forEach((listener) => listener({ key }));
  return {
    get: async (key) => data.get(key) ?? null,
    set: async (key, value) => (data.set(key, value), changed(key)),
    delete: async (key) => (data.delete(key), changed(key)),
    keys: async () => [...data.keys()],
    onDidChange: (listener) => (listeners.push(listener), { dispose() {} }),
  };
}

test('two pages share one board and one can ask the other to open a view', async () => {
  const storage = fakeStorage();
  let asked = 0;
  const panel = createBoard(storage, { change: () => {} });
  const wall = createBoard(storage, { change: () => {}, request: () => (asked += 1) });
  assert.equal(panel.views(), undefined);
  await panel.update((views) => addView(views, { kind: 'projects' }));
  await wall.update((views) => addView(views, { kind: 'ticket', ticket: 'PA-1' }));
  assert.deepEqual(kinds(panel.views() ?? []), ['ticket', 'projects']);

  assert.equal(await wall.requested(), undefined);
  await panel.request({ kind: 'ticket', ticket: 'PA-1' });
  assert.ok(asked > 0);
  assert.deepEqual(await wall.requested(), { kind: 'ticket', ticket: 'PA-1' });
  assert.equal(await wall.requested(), undefined);
  await panel.request(null);
  assert.equal(await wall.requested(), null);
});

const ticket = (key: string, category: 'todo' | 'in_progress' | 'done', waitsFor: string[] = []) =>
  ({ key, title: key, status: { name: '', category }, waitsFor }) as unknown as WaveTicket;
const wavesOf = (...tickets: WaveTicket[]) =>
  ({ project: 'PA', milestone: 'V2', waves: [{ number: 1, tickets }] }) as unknown as Waves;

test('the ticket that the most work waits for is the one to look at', () => {
  const tied = wavesOf(
    ticket('PA-1', 'done'),
    ticket('PA-2', 'todo'),
    ticket('PA-3', 'in_progress'),
    ticket('PA-4', 'todo', ['PA-1', 'PA-2']),
    ticket('PA-5', 'todo', ['PA-1', 'PA-3']),
  );
  assert.equal(mostBlocking(tied), 'PA-3');
  assert.equal(mostBlocking(wavesOf(ticket('PA-1', 'todo'))), null);
});

test('builds a board with what is missing and takes nothing away', () => {
  const milestone = { project: 'PA', name: 'V2' } as Milestone;
  const waves = wavesOf(ticket('PA-3', 'in_progress'), ticket('PA-5', 'todo', ['PA-3']));
  const sources = readyBoard(milestone, waves);
  assert.deepEqual(kinds(fill([], sources)), ['waves', 'map', 'branches', 'load', 'projects']);
  assert.equal(fill([], sources)[0]?.pinned, true);

  const mine = changeView(board(), '["ticket","PA-1"]', { name: 'El mío', pinned: true });
  const filled = fill(mine, sources);
  assert.deepEqual(kinds(filled), ['ticket', 'map', 'branches', 'projects', 'waves', 'load']);
  assert.equal(ordered(filled)[0]?.name, 'El mío');
  assert.deepEqual(fill(filled, sources), filled);
  assert.deepEqual(
    readyBoard(undefined, undefined).map(({ kind }) => kind),
    ['branches', 'projects'],
  );
});
