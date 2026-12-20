import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  makeClient,
  ME,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import { ApprovalsView } from '.';

const prompt = (number: number, status: string, body: string, created_at: string) => ({
  number,
  status,
  body,
  note: number === 2 ? 'Run the tests first' : '',
  proposed_by: 'bolt',
  decided_by: null,
  created_at,
  decided_at: null,
});

const version = {
  number: 3,
  status: 'in_review',
  note: 'Dates with zone',
  created_by: 'atlas',
  created_at: '2026-12-19T10:00:00Z',
  tests_passed: 5,
  tests_total: 5,
  test_log: null,
  tested_at: '2026-12-19T10:00:00Z',
  files: [{ path: 'SKILL.md', content: '# Jira\nNew step' }],
};

function setup(admin: boolean) {
  const calls = mockFetch({
    'GET /api/v1/agents': {
      status: 200,
      body: [{ handle: 'bolt', display_name: 'Bolt', prompts_pending: 1 }],
    },
    'GET /api/v1/agents/bolt/prompt-versions': {
      status: 200,
      body: [
        prompt(2, 'proposed', 'Be brief.\nRun the tests.', '2026-12-20T09:00:00Z'),
        prompt(1, 'approved', 'Be brief.', '2026-12-01T09:00:00Z'),
      ],
    },
    'POST /api/v1/agents/bolt/prompt-versions/2/approve': {
      status: 200,
      body: prompt(2, 'approved', '', '2026-12-20T09:00:00Z'),
    },
    'GET /api/v1/skills': {
      status: 200,
      body: [{ slug: 'jira', name: 'Jira', approved_version: null, latest: version }],
    },
    'GET /api/v1/skills/jira': { status: 200, body: { slug: 'jira', approved_version: null } },
    'GET /api/v1/skills/jira/versions/3': { status: 200, body: version },
    'GET /api/v1/folio/me': { status: 404, body: {} },
  });
  renderWithProviders(<ApprovalsView />, makeClient({ ...ME, is_instance_admin: admin }));
  return calls;
}

describe('ApprovalsView', () => {
  it('lists prompts and skills waiting, shows the change and approves with A', async () => {
    const calls = setup(true);
    const list = await screen.findByRole('list', { name: 'Waiting for approval' });
    expect(within(list).getAllByRole('button')).toHaveLength(2);
    expect(screen.getByText('2 things wait for a person')).toBeInTheDocument();
    expect(await screen.findByText("Bolt's prompt · v2")).toBeInTheDocument();
    expect(screen.getByText('Run the tests.')).toBeInTheDocument();

    await userEvent.keyboard('a');
    expect(await screen.findByText('Approved.')).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/prompt-versions/2/approve'))).toBe(true);

    await userEvent.keyboard('j');
    expect(await screen.findByText('Jira · v3')).toBeInTheDocument();
    expect(screen.getByText('5/5')).toBeInTheDocument();
  });

  it('lets a member see the proposal but not decide it', async () => {
    setup(false);
    expect(await screen.findByText("Bolt's prompt · v2")).toBeInTheDocument();
    expect(screen.getByText(/instance admin decides this/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Approve/ })).not.toBeInTheDocument();
  });
});
