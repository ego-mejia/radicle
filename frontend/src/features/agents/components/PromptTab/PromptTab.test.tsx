import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  makeClient,
  ME,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import type { Agent } from '../../../../services/api/agents';
import { PromptTab } from '.';

const AGENT = { handle: 'bolt', display_name: 'Bolt' } as Agent;
const version = (number: number, status: string, in_use = false) => ({
  number,
  body: `# Bolt v${number}\nRun the tests first.`,
  note: `Note ${number}`,
  status,
  in_use,
  proposed_by: 'monica',
  decided_by: status === 'proposed' ? null : 'monica',
  created_at: '2026-12-18T10:00:00Z',
  decided_at: null,
});

function setup(admin: boolean, calls: string[] = []) {
  mockFetch({
    'GET /api/v1/agents/bolt/prompt-versions': {
      status: 200,
      body: [version(2, 'proposed'), version(1, 'approved', true)],
    },
    'POST /api/v1/agents/bolt/prompt-versions/2/approve': () => {
      calls.push('approve 2');
      return { status: 200, body: version(2, 'approved', true) };
    },
    'POST /api/v1/agents/bolt/prompt-versions': () => {
      calls.push('propose');
      return { status: 201, body: version(3, 'proposed') };
    },
  });
  renderWithProviders(<PromptTab agent={AGENT} />, makeClient({ ...ME, is_instance_admin: admin }));
}

describe('PromptTab', () => {
  it('shows the version in use and lets an admin approve the proposed one', async () => {
    const calls: string[] = [];
    setup(true, calls);
    expect(await screen.findByText('In use: v1')).toBeInTheDocument();
    expect(screen.getByLabelText('Prompt v1')).toHaveTextContent('# Bolt v1');
    const versions = screen.getByRole('complementary', { name: 'Versions' });
    fireEvent.click(within(versions).getByRole('button', { name: 'Approve' }));
    await screen.findByText('v2 is now in use.');
    expect(calls).toEqual(['approve 2']);
  });

  it('lets anyone propose a version but only admins decide', async () => {
    const calls: string[] = [];
    setup(false, calls);
    await screen.findByText('In use: v1');
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'v2' }));
    expect(screen.getByText('v2 to approve')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'New version' }));
    expect(screen.getByLabelText('Prompt text')).toHaveValue('# Bolt v1\nRun the tests first.');
    fireEvent.click(screen.getByRole('button', { name: 'Propose version' }));
    await screen.findByText('You proposed v3. It waits in To approve.');
    expect(calls).toEqual(['propose']);
  });
});
