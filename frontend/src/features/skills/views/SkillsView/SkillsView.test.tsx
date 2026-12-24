import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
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

function setup(skills: unknown[]) {
  mockFetch({
    'GET /api/v1/skills': { status: 200, body: skills },
    'GET /api/v1/agents': {
      status: 200,
      body: [{ handle: 'bolt', display_name: 'Bolt', color: '#F0A33A' }],
    },
  });
  renderWithProviders(<SkillsView />);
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
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find a skill' }), 'TRI');
    expect(screen.getAllByRole('link', { name: /jira|spec|triage/ })).toHaveLength(1);
    await userEvent.clear(screen.getByRole('searchbox'));
    await userEvent.click(screen.getByRole('button', { name: 'MONI' }));
    expect(screen.getAllByRole('link', { name: /jira|spec|triage/ })).toHaveLength(1);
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
});
