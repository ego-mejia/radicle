import { assert, test } from 'orca/testing';
import type { Project } from '../protocol';
import { createQueries } from './queries';

type Pending = { name: string; input: unknown; answer: (projects: Project[]) => Promise<void> };

function setup() {
  const asked: Pending[] = [];
  let drawn = 0;
  const ask = (name: string, input: unknown) =>
    new Promise((resolve) => {
      const answer = async (data: Project[]) => {
        resolve({ ok: true, data });
        await Promise.resolve();
      };
      asked.push({ name, input, answer });
    });
  const queries = createQueries(ask as Parameters<typeof createQueries>[0], () => (drawn += 1));
  const read = () => {
    const answer = queries.read('projects.list');
    return answer?.ok ? answer.data.map((p) => p.key) : undefined;
  };
  return { asked, queries, read, drawn: () => drawn };
}
const project = (key: string): Project => ({ key, name: key, open: 1 });

test('asks once and draws again when the answer arrives', async () => {
  const { asked, read, drawn } = setup();
  assert.equal(read(), undefined);
  assert.equal(read(), undefined);
  assert.equal(asked.length, 1);
  await asked[0]?.answer([project('PA')]);
  assert.deepEqual(read(), ['PA']);
  assert.equal(drawn(), 1);
  assert.equal(asked.length, 1);
});

test('keeps the last answer while a refresh is on its way, and redraws only for news', async () => {
  const { asked, queries, read, drawn } = setup();
  read();
  await asked[0]?.answer([project('PA')]);
  queries.refresh();
  assert.deepEqual(read(), ['PA']);
  assert.equal(asked.length, 2);
  const before = drawn();
  await asked[1]?.answer([project('PA')]);
  assert.equal(drawn(), before);
});

test('an old answer never replaces a newer one, nor another connection', async () => {
  const { asked, queries, read } = setup();
  read();
  queries.refresh();
  read();
  await asked[1]?.answer([project('NEW')]);
  await asked[0]?.answer([project('OLD')]);
  assert.deepEqual(read(), ['NEW']);

  queries.refresh();
  read();
  queries.clear();
  await asked[2]?.answer([project('OTHER')]);
  assert.equal(read(), undefined);
});
