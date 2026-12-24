import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, assert, beforeEach, mockHost, mountWorker, test } from 'orca/testing';
import * as main from '../worker';
import { ticketIn, readBranches } from './branches';
import { fakeRadicle, type FakeRadicle } from './fakeRadicle';
import { gitIn, linesOf } from './git';

let folder = '';
let radicle: FakeRadicle | undefined;

const git = (...args: string[]) =>
  execFileSync('git', ['-C', folder, ...args], {
    env: {
      ...process.env,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_SYSTEM: '/dev/null',
      GIT_AUTHOR_NAME: 'Mónica',
      GIT_AUTHOR_EMAIL: 'monica@example.com',
      GIT_COMMITTER_NAME: 'Mónica',
      GIT_COMMITTER_EMAIL: 'monica@example.com',
    },
  }).toString();

async function commit(message: string, file: string, lines = 1) {
  await writeFile(join(folder, file), `${message}\n`.repeat(lines));
  git('add', '-A');
  git('commit', '-q', '-m', message);
}

/** A branch that is merged with a pull request into the one it left. */
async function merge(into: string, branch: string, message: string, pr: number) {
  git('switch', '-q', '-c', branch, into);
  await commit(message, `${pr}.txt`, 3);
  git('switch', '-q', into);
  git('merge', '-q', '--no-ff', branch, '-m', `Merge pull request #${pr} from x`, '-m', message);
  git('branch', '-q', '-D', branch);
}

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'radicle-git-'));
  git('init', '-q', '-b', 'main');
  await commit('feat: the shop', 'shop.txt');
});
afterEach(async () => {
  await rm(folder, { recursive: true });
  await radicle?.close();
  radicle = undefined;
});

test('reads the lines of a change and the ticket a text is about', () => {
  assert.deepEqual(linesOf(' 2 files changed, 51 insertions(+), 1 deletion(-)'), {
    added: 51,
    removed: 1,
  });
  assert.deepEqual(linesOf(''), { added: 0, removed: 0 });
  assert.equal(ticketIn('fix/pa-12-cart', ['PA']), 'PA-12');
  assert.equal(ticketIn('uses utf-8 and closes PA-3', ['PA']), 'PA-3');
  assert.equal(ticketIn('uses utf-8', []), null);
});

test('groups what is merged, what is ready and what is being written by ticket', async () => {
  git('switch', '-q', '-c', 'feat/v2');
  await merge('feat/v2', 'feat/model', 'feat: the model (PA-7)', 41);
  await merge('feat/v2', 'feat/api', 'feat: the API (PA-7)', 42);
  git('switch', '-q', '-c', 'feat/form');
  await commit('feat: the form (PA-9)', 'form.txt', 5);
  git('switch', '-q', '-c', 'feat/errors');
  await commit('feat: the errors (PA-9)', 'errors.txt', 2);
  git('branch', '-q', 'feat/same-errors');
  await writeFile(join(folder, 'draft.txt'), 'still writing');
  git('worktree', 'list');

  const found = await readBranches(gitIn(folder), ['PA']);
  assert.ok(found);
  assert.deepEqual([found.trunk, found.prs, found.groups.length], ['main', 2, 1]);
  const [group] = found.groups;
  assert.equal(group?.base, 'feat/v2');
  assert.deepEqual(
    group?.rows.map(({ key, added, parts }) => [key, added, parts.map(({ state }) => state)]),
    [
      ['PA-9', 7, ['ready', 'ready', 'working']],
      ['PA-7', 6, ['merged', 'merged']],
    ],
  );
  assert.deepEqual(
    group?.rows[1]?.parts.map(({ name }) => name),
    ['#41', '#42'],
  );
});

test('leaves out old branches and those squashed into the trunk', async () => {
  git('switch', '-q', '-c', 'fix/coupon');
  await commit('fix: the coupon', 'coupon.txt');
  git('switch', '-q', 'main');
  await commit('fix: the coupon (#5)', 'coupon.txt', 2);
  git('switch', '-q', '-c', 'fix/tax');
  await commit('fix: the tax', 'tax.txt');

  const now = (await readBranches(gitIn(folder), []))?.groups;
  assert.deepEqual(
    now?.map(({ base, rows }) => [base, rows.map(({ key, title }) => [key, title])]),
    [[null, [[null, 'fix: the tax']]]],
  );
  const nextMonth = Date.now() + 30 * 86_400_000;
  assert.deepEqual((await readBranches(gitIn(folder), [], nextMonth))?.groups, []);
});

test('takes the project on screen and the titles of Radicle', async () => {
  git('switch', '-q', '-c', 'fix/pa-4');
  await commit('fix: reload', 'reload.txt');
  radicle = await fakeRadicle({
    'GET /projects': {
      body: { items: [{ key: 'PA', name: 'Pagos', open_tickets: 1 }], next_cursor: null },
    },
    'GET /tickets': {
      body: { items: [{ key: 'PA-4', title: 'El cupón se pierde' }], next_cursor: null },
    },
  });
  const secrets = { connection: JSON.stringify({ url: radicle.url, token: 'rdc_good' }) };
  const at = async (workspace: { path: string; hostId: string } | null) => {
    const focused = { workspaceId: 'w1', branch: 'main', displayName: 'tienda', terminals: [] };
    const known = { id: 'w1', kind: 'worktree', name: 'tienda', branch: 'main', ...workspace };
    const host = mockHost({
      secrets,
      results: {
        'workspace.readContext': workspace && focused,
        'workspace.list': { workspaces: workspace ? [known] : [], truncated: false },
      },
    });
    const worker = await mountWorker(main, { host });
    const answer = await worker.request('branches.list');
    assert.ok(answer.ok);
    return answer.data;
  };
  const found = await at({ path: folder, hostId: 'local' });
  assert.ok(found.kind === 'branches');
  assert.deepEqual(
    found.groups[0]?.rows.map(({ key, title }) => [key, title]),
    [['PA-4', 'El cupón se pierde']],
  );
  assert.deepEqual(await at(null), { kind: 'nowhere' });
  assert.deepEqual(await at({ path: folder, hostId: 'ssh-1' }), { kind: 'remote' });
  assert.deepEqual(await at({ path: tmpdir(), hostId: 'local' }), { kind: 'none' });
});
