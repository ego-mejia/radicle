import { screen, waitFor } from '@testing-library/react';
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
import { SkillsTab } from '.';

const RAYO = { handle: 'rayo', display_name: 'Rayo' } as Agent;
const skill = (slug: string, rest = {}) => ({
  slug,
  name: slug,
  description: `What ${slug} does`,
  kind: null,
  pack: null,
  project: null,
  allowed: true,
  approved_version: 1,
  agents: [] as string[],
  ...rest,
});

function open(admin = true, more: Parameters<typeof mockFetch>[0] = {}) {
  let skills = [
    skill('calibrated-estimate', { kind: 'plan', pack: 'ego-mejia' }),
    skill('clear-writing', { kind: 'write', agents: ['rayo'] }),
    skill('our-notes', { approved_version: null }),
    skill('old-one', { kind: 'write', allowed: false }),
  ];
  const give = (on: boolean) => () => {
    skills = skills.map((s) =>
      s.slug === 'calibrated-estimate' ? { ...s, agents: on ? ['rayo'] : [] } : s,
    );
    return { status: 200, body: skills[0] };
  };
  const calls = mockFetch({
    'GET /api/v1/skills': () => ({ status: 200, body: skills }),
    'PUT /api/v1/skills/calibrated-estimate/agents/rayo': give(true),
    'DELETE /api/v1/skills/calibrated-estimate/agents/rayo': give(false),
    ...more,
  });
  const client = makeClient({ ...ME, is_instance_admin: admin });
  renderWithProviders(<SkillsTab agent={RAYO} />, client);
  return calls;
}

const toggle = (slug: string) => screen.findByRole('switch', { name: `Rayo loads it: ${slug}` });

describe('SkillsTab', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('gives a skill and takes it away with a click on its card', async () => {
    const calls = open();
    expect(await screen.findByText('Rayo loads 1 skill.')).toBeVisible();
    await userEvent.click(screen.getByText('What calibrated-estimate does'));
    await waitFor(async () => expect(await toggle('calibrated-estimate')).toBeChecked());
    expect(screen.getByText('Rayo loads 2 skills.')).toBeVisible();
    await userEvent.click(await toggle('calibrated-estimate'));
    await waitFor(async () => expect(await toggle('calibrated-estimate')).not.toBeChecked());
    expect(calls.filter((c) => c.method !== 'GET').map((c) => c.method)).toEqual(['PUT', 'DELETE']);
  });

  it('searches and filters by kind and by the ones it loads', async () => {
    open();
    await userEvent.type(await screen.findByRole('searchbox'), 'ego-mejia');
    expect(screen.getAllByRole('switch')).toHaveLength(1);
    await userEvent.clear(screen.getByRole('searchbox'));
    await userEvent.click(screen.getByRole('button', { name: 'Writing: 2' }));
    expect(screen.getAllByRole('switch')).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Loaded (1)' }));
    expect(await toggle('clear-writing')).toBeChecked();
    expect(screen.getAllByRole('switch')).toHaveLength(1);
    await userEvent.type(screen.getByRole('searchbox'), 'nothing like this');
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('finds the ones that do what you ask, to install and give at once', async () => {
    const tdd = {
      ...skill('tdd'),
      installed: false,
      pack: 'tools',
      pack_name: 'Tools',
      risk: 'low',
      found: [],
      why: 'What tdd does',
      words: [],
    };
    const body = { items: [tdd], by_meaning: true, indexing: false };
    open(true, { 'GET /api/v1/skill-search': { status: 200, body } });
    await userEvent.type(await screen.findByRole('searchbox'), 'write tests first');
    expect(
      await screen.findByRole('button', { name: 'Install and give it to Rayo' }),
    ).toBeVisible();
    expect(screen.queryByText('No skills with that filter.')).toBeNull();
  });

  it('says which ones it would not load yet, and links to each skill', async () => {
    open();
    expect(await screen.findByText('Not approved yet')).toBeVisible();
    expect(screen.getByText('Turned off')).toBeVisible();
    expect(screen.getByRole('link', { name: 'our-notes' })).toHaveAttribute(
      'href',
      '/skills/our-notes',
    );
  });

  it('is only to look at when you are not an admin', async () => {
    open(false);
    expect(await toggle('clear-writing')).toBeDisabled();
    expect(screen.getByText(/An admin chooses them/)).toBeVisible();
  });
});
