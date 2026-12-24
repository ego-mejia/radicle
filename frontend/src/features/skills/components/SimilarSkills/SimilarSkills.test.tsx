import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../../../i18n';
import type { Agent } from '../../../../services/api/agents';
import {
  makeClient,
  ME,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import { SimilarSkills } from '.';

const RAYO = { handle: 'rayo', display_name: 'Rayo' } as Agent;
const match = (slug: string, rest = {}) => ({
  slug,
  name: slug,
  description: `What ${slug} does with a review.`,
  kind: 'code',
  installed: true,
  pack: null as string | null,
  pack_name: null as string | null,
  approved_version: 1,
  allowed: true,
  agents: [] as string[],
  risk: null as string | null,
  found: [] as string[],
  why: `What ${slug} does with a review.`,
  words: ['review'],
  likeness: 0.8,
  ...rest,
});
const OFFERED = { installed: false, pack: 'tools', pack_name: 'Tools', allowed: false };

type Options = { agent?: Agent; admin?: boolean; hide?: string[]; body?: object; off?: boolean };

function open(items: unknown[], { agent, admin = true, hide, body, off }: Options = {}) {
  const calls = mockFetch({
    'GET /api/v1/skill-search': {
      status: 200,
      body: { items, by_meaning: true, indexing: false, ...body },
    },
    'POST /api/v1/skill-packs/tools/install': {
      status: 201,
      body: { here: [{ slug: 'tools-tdd', pack_slug: 'tdd', allowed: !off }] },
    },
    'PUT /api/v1/skills/tools-tdd/agents/rayo': { status: 200, body: {} },
    'PUT /api/v1/skills/notes/agents/rayo': { status: 200, body: {} },
  });
  const client = makeClient({ ...ME, is_instance_admin: admin });
  renderWithProviders(<SimilarSkills text="review" agent={agent} hide={hide} />, client);
  return calls;
}
const row = async (slug: string) => (await screen.findByText(slug)).closest('li') as HTMLElement;
const sent = (calls: ReturnType<typeof open>) =>
  calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path}`);

describe('SimilarSkills', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('says why each one is there', async () => {
    open(
      [
        match('told'),
        match('inside', { description: 'Ships it.', why: 'Ask for a review first.' }),
        match('alike', { words: [] }),
        match('here'),
      ],
      { hide: ['here'] },
    );
    expect(await screen.findByText(/from most to least alike/)).toBeVisible();
    expect(within(await row('told')).getByText('review').tagName).toBe('MARK');
    expect(within(await row('inside')).getByText(/It says:/)).toHaveTextContent(
      'It says: Ask for a review first.',
    );
    expect((await row('alike')).querySelector('mark')).toBeNull();
    expect(within(await row('told')).queryByText(/It says:/)).not.toBeInTheDocument();
    expect(screen.queryByText('here')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('installs only that skill of the package', async () => {
    const calls = open([match('tdd', { ...OFFERED, risk: 'high', found: ['tool_misuse'] })]);
    const found = await row('tdd');
    expect(within(found).getByText('High risk')).toBeVisible();
    await userEvent.click(within(found).getByRole('button', { name: 'Install' }));
    expect(await screen.findByText('tools-tdd is installed.')).toBeVisible();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ skills: ['tdd'] });
  });

  it('opens the package when someone has to look at it first', async () => {
    const calls = mockFetch({
      'GET /api/v1/skill-search': {
        status: 200,
        body: { items: [match('tdd', OFFERED)], by_meaning: true, indexing: false },
      },
      'POST /api/v1/skill-packs/tools/install': {
        status: 409,
        body: { type: 'https://radicle.dev/problems/skill_pack_needs_ok', detail: 'accept: true' },
      },
    });
    renderWithProviders(
      <SimilarSkills text="review" />,
      makeClient({ ...ME, is_instance_admin: true }),
    );
    await userEvent.click(within(await row('tdd')).getByRole('button', { name: 'Install' }));
    expect(await screen.findByText('Look at what Tools has first.')).toBeVisible();
    expect(screen.queryByText('accept: true')).not.toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
  });

  it('gives it to the agent, installing it before if it takes', async () => {
    const calls = open(
      [match('tdd', OFFERED), match('notes'), match('mine', { agents: ['rayo'] })],
      { agent: RAYO },
    );
    expect(within(await row('mine')).getByText('Rayo loads it')).toBeVisible();
    const install = await screen.findByRole('button', { name: 'Install and give it to Rayo' });
    await userEvent.click(install);
    expect(await screen.findByText('Rayo loads tools-tdd now.')).toBeVisible();
    await userEvent.click(await screen.findByRole('button', { name: 'Give it to Rayo' }));
    await waitFor(() => expect(sent(calls)).toHaveLength(3));
    expect(sent(calls)[2]).toMatch(/PUT .*\/skills\/notes\/agents\/rayo$/);
  });

  it('warns when what it installed is turned off', async () => {
    open([match('tdd', OFFERED)], { agent: RAYO, off: true });
    await userEvent.click(await screen.findByRole('button', { name: /Install and give/ }));
    expect(await screen.findByText(/arrived turned off because of its risk/)).toBeVisible();
  });

  it('only shows them to who can not install, and says how it is looking', async () => {
    open([match('tdd', OFFERED)], { admin: false, body: { by_meaning: false, indexing: true } });
    await row('tdd');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText(/It looks for words/)).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Turn one on' })).not.toBeInTheDocument();
    expect(screen.getByText(/Radicle is reading new skills/)).toBeVisible();
  });

  it('says when nothing does that', async () => {
    open([]);
    expect(await screen.findByText('No skill does anything like that.')).toBeVisible();
  });
});
