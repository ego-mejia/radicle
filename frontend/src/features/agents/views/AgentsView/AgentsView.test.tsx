import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  makeClient,
  ME,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import { AgentsView } from '.';

const agent = (handle: string, department: string, extra: object = {}) => ({
  handle,
  display_name: handle[0]!.toUpperCase() + handle.slice(1),
  is_active: true,
  department,
  role: 'Backend',
  color: '#F0A33A',
  mcp_tools: null,
  prompt_in_use: 3,
  prompts_pending: 0,
  tasks_enabled: 2,
  builtin: false,
  created_at: '2026-12-01T10:00:00Z',
  ...extra,
});

const ticket = (key: string, handle: string, category: string) => ({
  key,
  title: `Work ${key}`,
  assignee: { handle, display_name: handle, kind: 'agent' },
  status: { name: category, category },
});

function setup(agents: unknown[], tickets: unknown[] = [], admin = false) {
  mockFetch({
    'GET /api/v1/agents': { status: 200, body: agents },
    'GET /api/v1/tickets': { status: 200, body: { items: tickets, next_cursor: null } },
  });
  renderWithProviders(<AgentsView />, makeClient({ ...ME, is_instance_admin: admin }));
}

describe('AgentsView', () => {
  it('groups the agents by department and says what each one is on', async () => {
    setup(
      [
        agent('bolt', 'Backend', { prompts_pending: 1 }),
        agent('lupa', 'Backend', { mcp_tools: ['get_ticket'] }),
        agent('atlas', ''),
      ],
      [ticket('RAD-7', 'bolt', 'in_progress'), ticket('RAD-8', 'lupa', 'todo')],
    );
    const backend = await screen.findByRole('region', { name: 'Backend' });
    const bolt = within(backend).getByRole('article', { name: 'Bolt' });
    expect(within(bolt).getByText('RAD-7')).toBeInTheDocument();
    expect(within(bolt).getByText('1 version to approve')).toBeInTheDocument();
    const lupa = within(backend).getByRole('article', { name: 'Lupa' });
    expect(within(lupa).getByText('Free')).toBeInTheDocument();
    expect(within(lupa).getByRole('link', { name: /Permissions\s*1/ })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'No department' })).toBeInTheDocument();
    expect(screen.getByText(/3 agents · 1 working · 1 prompt to approve/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New agent' })).not.toBeInTheDocument();
  });

  it('marks the agents that come with Radicle and lets admins turn any agent on or off', async () => {
    setup(
      [
        agent('bolt', 'Backend'),
        agent('lupa', 'Quality', { builtin: true, is_active: false, mcp_tools: ['get_ticket'] }),
      ],
      [],
      true,
    );
    const lupa = await screen.findByRole('article', { name: 'Lupa' });
    expect(within(lupa).getByText('Comes with Radicle')).toBeInTheDocument();
    expect(within(lupa).getByRole('switch', { name: 'Turn Lupa on or off' })).not.toBeChecked();
    const bolt = screen.getByRole('article', { name: 'Bolt' });
    expect(within(bolt).queryByText('Comes with Radicle')).not.toBeInTheDocument();
    expect(within(bolt).getByRole('switch', { name: 'Turn Bolt on or off' })).toBeChecked();
  });

  it('hides the switch from people who are not admins', async () => {
    setup([agent('lupa', 'Quality', { builtin: true })]);
    await screen.findByRole('article', { name: 'Lupa' });
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('offers a new agent to admins and an empty state when there are none', async () => {
    setup([], [], true);
    expect(await screen.findByText(/No agents yet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New agent' })).toHaveAttribute(
      'href',
      '/admin?tab=agents',
    );
  });
});
