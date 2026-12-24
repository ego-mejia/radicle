import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, assert, beforeEach, test } from 'orca/testing';
import { ticketIn, readBranches } from './branches';
import { gitIn, linesOf } from './git';

let folder = '';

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
