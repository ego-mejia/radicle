import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  ME,
  makeClient,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import { SkillsView } from '.';

const version = (number: number, status: string, extra: object = {}) => ({
  number,
  status,
  note: '',
  created_by: 'bolt',
  decided_by: null,
  created_at: '2026-12-18T10:00:00Z',
  decided_at: null,
  tests_passed: null,
  tests_total: null,
  tested_at: null,
  ...extra,
});

const skill = (slug: string, extra: object) => ({
  slug,
  name: slug.replace('-', ' '),
  description: `Does ${slug}`,
  when_to_use: '',
  project: null,
  created_by: 'bolt',
  approved_version: null,
  agents: [],
  latest: version(1, 'draft'),
  allowed: true,
  kind: null,
  pack: null,
  updated_at: '2026-12-18T10:00:00Z',
  ...extra,
});

const PACK = {
  id: 'ponytail',
  name: 'Ponytail',
  repo: 'DietrichGebert/ponytail',
  commit: 'a'.repeat(40),
  license: 'MIT',
  about: { en: 'The best code is the code you never write.', es: 'El mejor código no se escribe.' },
  needs: null,
  off: false,
  reviewed_at: '2026-12-23',
  reviewer: 'SkillSpector 2.14.0',
  skills: [
    {
      slug: 'ponytail',
      description: 'Writes less.',
      kind: 'code',
      files: 1,
      risk: 'low',
      found: [],
    },
  ],
  installed: null,
  link: null,
};

const NOTHING = {
  status: 200,
  body: { items: [] as unknown[], by_meaning: true, indexing: false },
};

function setup(
  skills: unknown[],
  path = '/',
  search = NOTHING,
  extra: Parameters<typeof mockFetch>[0] = {},
) {
  const calls = mockFetch({
    'GET /api/v1/skill-packs': { status: 200, body: [PACK] },
    'POST /api/v1/skill-packs/ponytail/install': { status: 201, body: { ...PACK, here: [] } },
    'GET /api/v1/skills': { status: 200, body: skills },
    'GET /api/v1/skill-search': search,
    'GET /api/v1/agents': {
      status: 200,
      body: [{ handle: 'bolt', display_name: 'Bolt', color: '#F0A33A' }],
    },
    ...extra,
  });
  renderWithProviders(<SkillsView />, makeClient({ ...ME, is_instance_admin: true }), path);
  return calls;
}

describe('SkillsView', () => {
  it('shows each skill with its state, tests and project, and filters them', async () => {
    setup([
      skill('import-jira', {
        approved_version: 2,
        project: 'MONI',
        agents: ['bolt'],
        latest: version(2, 'approved', { tests_passed: 4, tests_total: 5 }),
      }),
      skill('write-spec', { approved_version: 1, latest: version(2, 'in_review') }),
      skill('triage', {}),
    ]);
    const jira = await screen.findByRole('link', { name: /import jira/ });
    expect(within(jira).getByText('In use: v2')).toBeInTheDocument();
    expect(within(jira).getByText('4 of 5 tests')).toBeInTheDocument();
    expect(within(jira).getByText('MONI')).toBeInTheDocument();
    expect(screen.getByText(/3 skills · 1 in use · 1 to approve/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'To approve' }));
    expect(screen.getByRole('link', { name: /write spec/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /import jira/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'All' }));
    await userEvent.type(screen.getByRole('searchbox', { name: /Find a skill/ }), 'TRI');
    expect(screen.getAllByRole('link', { name: /jira|spec|triage/ })).toHaveLength(1);
    await userEvent.clear(screen.getByRole('searchbox'));
    await userEvent.click(screen.getByRole('button', { name: 'MONI' }));
    expect(screen.getAllByRole('link', { name: /jira|spec|triage/ })).toHaveLength(1);
  });

  it('looks by what skills do in both tabs, the ones on the page only once', async () => {
    const found = (slug: string, installed: boolean) => ({
      slug,
      name: slug,
      description: `For ${slug}`,
      kind: null,
      installed,
      pack: installed ? null : 'ponytail',
      pack_name: installed ? null : 'Ponytail',
      allowed: installed,
      agents: [],
      risk: null,
      found: [],
      why: `For ${slug}`,
      words: [],
    });
    const items = [found('triage', true), found('review', false)];
    const search = { status: 200, body: { items, by_meaning: true, indexing: false } };
    setup([skill('triage', {})], '/', search);
    await userEvent.type(await screen.findByRole('searchbox', { name: /Find a skill/ }), 'triage');
    const similar = await screen.findByRole('region', { name: 'Like what you are looking for' });
    expect(await within(similar).findAllByRole('listitem')).toHaveLength(1);
    expect(within(similar).getByRole('link', { name: 'review' })).toBeVisible();

    cleanup();
    setup([skill('triage', {})], '/skills?tab=packs', search);
    await userEvent.type(
      await screen.findByRole('searchbox', { name: /Find in 1 skill/ }),
      'triage',
    );
    const both = await screen.findByRole('region', { name: 'Like what you are looking for' });
    expect(await within(both).findAllByRole('listitem')).toHaveLength(2);
  });

  it('says how to start when there are no skills', async () => {
    setup([]);
    expect(await screen.findByText(/No skills yet/)).toBeInTheDocument();
  });

  it('says which skills are off and the package they came with', async () => {
    setup([
      skill('careful', { approved_version: 1, allowed: false, kind: 'security', pack: 'gstack' }),
    ]);
    const card = await screen.findByRole('link', { name: /careful/ });
    expect(screen.getByText(/1 skill · 0 in use/)).toBeInTheDocument();
    expect(within(card).getByText('Off')).toBeInTheDocument();
    expect(within(card).getByText('gstack')).toBeInTheDocument();
    expect(within(card).getByRole('img', { name: 'Security' })).toBeInTheDocument();
  });

  it('shows the packages in their own tab, with an example, and installs one', async () => {
    const calls = setup([], '/skills?tab=packs');
    const card = await screen.findByRole('article', { name: 'Ponytail' });
    expect(
      within(card).getByText('The best code is the code you never write.'),
    ).toBeInTheDocument();

    await userEvent.click(within(card).getByRole('button', { name: 'See an example' }));
    const dialog = screen.getByRole('dialog', { name: 'Ponytail, with an example' });
    expect(within(dialog).getByText('<input type="date" name="date">')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));

    await userEvent.click(within(card).getByRole('button', { name: 'Install' }));
    expect(await screen.findByText(/Ponytail is installed/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(true);
  });

  it('reads a pasted link and opens what it found, or says what is wrong with it', async () => {
    const link = {
      url: 'monica/tools',
      ref: 'HEAD',
      folder: '',
      state: 'reading',
      done: 0,
      total: 0,
      error: null,
      by: 'luis',
      picture: false,
      doubts: [],
    };
    const linked = { ...PACK, id: 'monica-tools', name: 'tools', repo: 'monica/tools', link };
    let known = false;
    const calls = setup([], '/skills?tab=packs', NOTHING, {
      'POST /api/v1/skill-packs': () => {
        if (known) return { status: 202, body: { ...linked, here: [] } };
        known = true;
        const problem = { type: '/problems/invalid_link', detail: 'Paste a link to GitHub.' };
        return { status: 422, body: problem };
      },
      'GET /api/v1/skill-packs/monica-tools': { status: 200, body: { ...linked, here: [] } },
    });
    const field = await screen.findByRole('textbox', { name: 'Paste a GitHub link' });
    expect(screen.getByRole('button', { name: 'Read' })).toBeDisabled();
    await userEvent.type(field, 'gitlab.com/x{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Paste a link to GitHub.');
    await userEvent.clear(field);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await userEvent.type(field, ' monica/tools {Enter}');
    expect(await screen.findByText('Reading the repository…')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'tools' })).toBeVisible();
    expect(calls.filter((c) => c.method === 'POST').at(-1)?.body).toEqual({ url: 'monica/tools' });
  });

  it('lists the ones that came with a link, to look at before installing', async () => {
    const base = { url: 'x/y', ref: 'HEAD', folder: 'skills', done: 0, total: 0, doubts: [] };
    const one = (id: string, state: string, extra: object = {}) => ({
      ...PACK,
      id,
      name: id,
      reviewer: null,
      link: { ...base, state, error: null, by: null, picture: false },
      ...extra,
    });
    const body = [one('ready', 'ready', { license: null }), one('broken', 'failed'), PACK];
    setup([], '/skills?tab=packs', NOTHING, {
      'GET /api/v1/skill-packs': { status: 200, body },
    });
    const ready = await screen.findByRole('article', { name: 'ready' });
    expect(within(ready).getByText('No license')).toBeInTheDocument();
    expect(within(ready).getByText('From a link')).toBeInTheDocument();
    expect(within(ready).getByRole('link', { name: 'See skills' })).toBeInTheDocument();
    expect(within(ready).queryByRole('button')).not.toBeInTheDocument();
    const broken = screen.getByRole('article', { name: 'broken' });
    expect(within(broken).getByText('It could not be read')).toBeInTheDocument();
    // The note is about the ones Radicle offers.
    expect(screen.getByText(/reviewed with SkillSpector 2.14.0/)).toBeInTheDocument();
  });
});
