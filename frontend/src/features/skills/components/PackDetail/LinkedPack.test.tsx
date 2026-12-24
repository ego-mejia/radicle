import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  ME,
  makeClient,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import { PackDetail } from '.';

const AT = '/api/v1/skill-packs/monica-tools';

const skill = (slug: string, extra: object = {}) => ({
  slug,
  description: `What ${slug} is for`,
  kind: null,
  files: 1,
  risk: 'low',
  found: [],
  ...extra,
});

const LINK = {
  url: 'https://github.com/monica/tools/tree/main/skills',
  ref: 'main',
  folder: 'skills',
  state: 'ready',
  done: 2,
  total: 2,
  error: null,
  by: 'monica',
  picture: true,
  left_out: [],
  doubts: [],
};

const pack = (extra: object = {}, link: object = {}) => ({
  id: 'monica-tools',
  name: 'tools',
  repo: 'monica/tools',
  commit: 'a'.repeat(40),
  license: 'MIT',
  about: { en: 'Tools for agents.' },
  needs: null,
  off: false,
  reviewed_at: '2026-12-24',
  reviewer: 'SkillSpector 2.4.1',
  skills: [skill('scan'), skill('tdd')],
  installed: null,
  here: [],
  link: { ...LINK, ...link },
  ...extra,
});

const unread = (link: object) => pack({ skills: [], commit: '', license: null }, link);

function setup(body: () => unknown, admin = true, extra: Parameters<typeof mockFetch>[0] = {}) {
  const calls = mockFetch({
    'GET /api/v1/agents': { status: 200, body: [] },
    [`GET ${AT}`]: () => ({ status: 200, body: body() }),
    ...extra,
  });
  renderWithProviders(
    <PackDetail id="monica-tools" />,
    makeClient({ ...ME, is_instance_admin: admin }),
  );
  return calls;
}

describe('a package added with a link', () => {
  it('says how the review goes until its skills are there', async () => {
    let now = unread({ state: 'reading', done: 1, total: 2, picture: false });
    setup(() => now);
    const bar = await screen.findByRole('progressbar', { name: 'Reviewing the skills: 1 of 2' });
    expect(bar).toHaveAttribute('aria-valuenow', '1');
    expect(screen.queryByRole('button', { name: /Install/ })).not.toBeInTheDocument();
    expect(screen.queryByText('No license')).not.toBeInTheDocument();
    now = pack();
    expect(
      await screen.findByRole('button', { name: 'Install 2 skills' }, { timeout: 4000 }),
    ).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'monica/tools/skills · main · aaaaaaa' }),
    ).toHaveAttribute('href', `https://github.com/monica/tools/tree/${'a'.repeat(40)}/skills`);
    expect(screen.getByText('MIT')).toBeInTheDocument();
    expect(screen.getByText(/SkillSpector 2.4.1 reviewed these files/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'See an example' })).not.toBeInTheDocument();
  });

  it('installs a clean one without asking', async () => {
    const calls = setup(() => pack(), true, {
      [`POST ${AT}/install`]: { status: 201, body: pack() },
    });
    await userEvent.click(await screen.findByRole('button', { name: 'Install 2 skills' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')?.body).toEqual({}));
  });

  it('says why to look twice and installs only after a yes', async () => {
    const body = pack({
      license: null,
      skills: [
        skill('scan', { risk: 'high', found: ['data_exfiltration'] }),
        skill('tdd'),
        skill('part', { risk: 'partial' }),
      ],
      link: { ...LINK, left_out: ['huge'] },
    });
    const calls = setup(() => body, true, { [`POST ${AT}/install`]: { status: 201, body } });
    expect(await screen.findByText('No license')).toBeInTheDocument();
    expect(screen.getByText(/^huge was left out/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Install 3 skills' }));
    const dialog = screen.getByRole('dialog', { name: 'Install 3 skills anyway?' });
    expect(within(dialog).getByText('The review found something in scan.')).toBeInTheDocument();
    expect(within(dialog).getByText(/found no license/)).toBeInTheDocument();
    expect(within(dialog).getByText('Not all of it was reviewed.')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(calls.some((c) => c.method === 'POST')).toBe(false);

    expect(screen.getByText(/1 skill could not be reviewed whole/)).toBeInTheDocument();
    for (const name of [/scan/, /part/])
      await userEvent.click(screen.getByRole('checkbox', { name }));
    await userEvent.click(screen.getByRole('button', { name: 'Install 1 skill' }));
    const again = screen.getByRole('dialog', { name: 'Install 1 skill anyway?' });
    expect(within(again).queryByText(/The review found/)).not.toBeInTheDocument();
    await userEvent.click(within(again).getByRole('button', { name: 'Install anyway' }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
        skills: ['tdd'],
        accept: true,
      }),
    );
  });

  it('tells how to have it reviewed and reads the link again', async () => {
    const skills = [skill('scan', { risk: 'unknown' })];
    const calls = setup(() => pack({ reviewer: null, skills }), true, {
      'POST /api/v1/skill-packs': { status: 202, body: pack() },
    });
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    expect(await screen.findByText('Not reviewed')).toBeInTheDocument();
    expect(screen.queryByText('No high risk flags')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(write).toHaveBeenCalledWith('uv tool install --python 3.13 skillspector');
    await user.click(screen.getByRole('button', { name: 'Read it again' }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ url: LINK.url }),
    );
  });

  it('says why it could not be read, and leaves the list', async () => {
    const error = 'There is no skill there: no folder has a SKILL.md.';
    const calls = setup(() => unread({ state: 'failed', error, total: 0 }), true, {
      [`DELETE ${AT}/link`]: { status: 204, body: undefined },
    });
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(error)).toBeInTheDocument();
    expect(within(alert).getByRole('button', { name: 'Read it again' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Take off the list' }));
    expect(await screen.findByText('monica/tools is off the list.')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true);
  });

  it('lets anyone look, and only admins change it', async () => {
    setup(() => pack({ reviewer: null }), false);
    expect(await screen.findByText('What tdd is for')).toBeInTheDocument();
    for (const name of [/Install/, 'Take off the list', 'Read it again', 'Copy'])
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
  });
});
