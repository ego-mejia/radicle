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

  it('lets anyone look, and only admins change it', async () => {
    setup(installed, false);
    expect(await screen.findByRole('switch', { name: 'Allow review' })).toBeDisabled();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });
});
