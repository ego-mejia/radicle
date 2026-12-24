import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  ME,
  makeClient,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import { PackDetail } from '.';

const inPack = (slug: string, extra: object = {}) => ({
  slug,
  description: `What ${slug} is for`,
  kind: 'code',
  files: 2,
  risk: 'low',
  found: [],
  ...extra,
});

const pack = (extra: object = {}) => ({
  id: 'gstack',
  name: 'gstack',
  repo: 'garrytan/gstack',
  commit: 'a'.repeat(40),
  license: 'MIT',
  about: { en: 'Review and QA.', es: 'Revisión y QA.' },
  needs: null,
  off: false,
  reviewed_at: '2026-12-23',
  reviewer: 'SkillSpector 2.14.0',
  skills: [
    inPack('careful', { kind: 'security', risk: 'high', found: ['tool_misuse'] }),
    inPack('review'),
    inPack('qa'),
  ],
  installed: null,
  link: null,
  here: [],
  ...extra,
});

const here = (slug: string, extra: object = {}) => ({
  slug,
  pack_slug: slug,
  name: slug,
  description: `Does ${slug}`,
  allowed: true,
  agents: [],
  latest: { number: 1, status: 'approved' },
  ...extra,
});

const installed = pack({
  installed: { commit: 'a'.repeat(40), by: 'monica', at: '2026-12-24T10:00:00Z', waiting: 0 },
  here: [here('review', { agents: ['bolt'] }), here('careful', { allowed: false })],
});

function setup(body: unknown, admin = true, extra: Parameters<typeof mockFetch>[0] = {}) {
  const calls = mockFetch({
    'GET /api/v1/agents': {
      status: 200,
      body: [
        { handle: 'bolt', display_name: 'Bolt', color: '#F0A33A' },
        { handle: 'fern', display_name: 'Fern', color: '#1D4ED8' },
      ],
    },
    'GET /api/v1/skill-packs/gstack': { status: 200, body },
    ...extra,
  });
  renderWithProviders(<PackDetail id="gstack" />, makeClient({ ...ME, is_instance_admin: admin }));
  return calls;
}

describe('PackDetail', () => {
  it('installs only the chosen skills and says what the review found', async () => {
    let now = pack();
    const calls = setup(null, true, {
      'GET /api/v1/skill-packs/gstack': () => ({ status: 200, body: now }),
      'POST /api/v1/skill-packs/gstack/install': () => {
        now = installed;
        return { status: 201, body: installed };
      },
    });
    expect(await screen.findByText('What careful is for')).toBeVisible();
    await userEvent.click(await screen.findByText('High risk'));
    expect(screen.getByText('Uses delicate commands')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Install 3 skills' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('checkbox', { name: /qa/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Install 2 skills' }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
        skills: ['careful', 'review'],
      }),
    );
    expect(await screen.findByText('The ones you left out')).toBeInTheDocument();
  });

  it('turns a skill on and gives it to an agent', async () => {
    const calls = setup(installed, true, {
      'PUT /api/v1/skills/careful/allowed': { status: 200, body: {} },
      'PUT /api/v1/skills/review/agents/fern': { status: 200, body: {} },
    });
    const who = await screen.findByRole('group', { name: 'Agents that load review' });
    expect(await within(who).findByRole('button', { name: 'Bolt' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(within(who).getByRole('button', { name: 'Fern' }));
    await userEvent.click(screen.getByRole('switch', { name: 'Allow careful' }));
    await waitFor(() => {
      const puts = calls.filter((c) => c.method === 'PUT').map((c) => c.path);
      expect(puts).toEqual(['/api/v1/skills/review/agents/fern', '/api/v1/skills/careful/allowed']);
    });
  });

  it('shows what changed on GitHub and sends it to approval', async () => {
    const commit = 'b'.repeat(40);
    const calls = setup(installed, true, {
      'GET /api/v1/skill-packs/gstack/changes': {
        status: 200,
        body: {
          commit,
          since: 'a'.repeat(40),
          skills: [
            { slug: 'review', action: 'changed', files: ['SKILL.md'] },
            { slug: 'careful', action: 'gone', files: [] },
          ],
        },
      },
      'POST /api/v1/skill-packs/gstack/update': {
        status: 200,
        body: { commit, since: 'a'.repeat(40), skills: [] },
      },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Look for changes' }));
    expect(await screen.findByText('No longer in the repository')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See the changes on GitHub' })).toHaveAttribute(
      'href',
      `https://github.com/garrytan/gstack/compare/${'a'.repeat(40)}...${commit}`,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ commit }));
    expect(await screen.findByText('1 skill went to approval.')).toBeInTheDocument();
  });

  it('asks before uninstalling', async () => {
    const calls = setup(installed, true, {
      'DELETE /api/v1/skill-packs/gstack': { status: 200, body: { skills: ['review', 'careful'] } },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Uninstall' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/It deletes 2 skills/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Uninstall' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
  });

  it('lets anyone look, and only admins change it', async () => {
    setup(installed, false);
    expect(await screen.findByRole('switch', { name: 'Allow review' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Uninstall' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Look for changes' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });
});
