import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, assert, beforeEach, mockHost, mountWorker, test } from 'orca/testing';
import * as main from '../worker';

let folder = '';

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'radicle-board-'));
});
afterEach(() => rm(folder, { recursive: true }));

const workspace = (hostId: string | null) => ({
  id: 'w1',
  kind: 'worktree',
  name: 'tienda',
  path: folder,
  branch: 'main',
  hostId,
});
const hostWith = (hostId: string | null, focused = true) =>
  mockHost({
    results: {
      'workspace.readContext': focused
        ? { workspaceId: 'w1', branch: 'main', displayName: 'tienda', terminals: [] }
        : null,
      'workspace.list': { workspaces: [workspace(hostId)], truncated: false },
      'editor.open': { opened: true },
    },
  });
const opened = (state: string, name = 'tienda') => ({
  ok: true,
  data: { state, workspace: name },
});

test('asks before creating the file, then opens it', async () => {
  const host = hostWith('local');
  const worker = await mountWorker(main, { host });
  assert.deepEqual(await worker.request('board.open', { create: false }), opened('asking'));
  assert.deepEqual(await readdir(folder), []);

  assert.deepEqual(await worker.request('board.open', { create: true }), opened('opened'));
  assert.equal(await readFile(join(folder, 'radicle.radicle-board'), 'utf8'), '');
  assert.deepEqual(host.callsOf('editor.open'), [
    { workspaceId: 'w1', path: 'radicle.radicle-board' },
  ]);
  assert.deepEqual(worker.refusals, []);
});

test('opens the board file that is already there and leaves it as it was', async () => {
  await writeFile(join(folder, '.radicle-board'), '');
  await writeFile(join(folder, 'equipo.radicle-board'), 'x');
  const host = hostWith(null);
  const worker = await mountWorker(main, { host });
  assert.deepEqual(await worker.request('board.open', { create: true }), opened('opened'));
  assert.deepEqual(host.callsOf('editor.open'), [
    { workspaceId: 'w1', path: 'equipo.radicle-board' },
  ]);
  assert.equal(await readFile(join(folder, 'equipo.radicle-board'), 'utf8'), 'x');
});

test('says when there is no project on screen, or it is on another computer', async () => {
  const none = await mountWorker(main, { host: hostWith('local', false) });
  assert.deepEqual(await none.request('board.open', { create: true }), opened('nowhere', ''));
  const remote = await mountWorker(main, { host: hostWith('ssh:casa') });
  assert.deepEqual(await remote.request('board.open', { create: true }), opened('remote'));
  assert.deepEqual(await readdir(folder), []);
});
