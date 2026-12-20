import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  makeClient,
  ME,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import type { Agent } from '../../../../services/api/agents';
import type { TicketSummary } from '../../../../services/api/types';
import { TasksTab } from '.';

const AGENT = { handle: 'bolt', display_name: 'Bolt' } as Agent;
const ticket = (key: string, category: string) =>
  ({ key, title: `Work ${key}`, status: { name: category, category } }) as TicketSummary;

function setup(admin: boolean) {
  const calls = mockFetch({
    'GET /api/v1/agents/bolt/tasks': {
      status: 200,
      body: [{ id: 't1', trigger: 'Every morning', action: 'Check main', enabled: true }],
    },
    'PATCH /api/v1/agents/bolt/tasks/t1': {
      status: 200,
      body: { id: 't1', trigger: 'x', action: 'y', enabled: false },
    },
    'POST /api/v1/agents/bolt/tasks': {
      status: 201,
      body: { id: 't2', trigger: 'x', action: 'y', enabled: true },
    },
  });
  renderWithProviders(
    <TasksTab agent={AGENT} tickets={[ticket('RAD-1', 'in_progress'), ticket('RAD-2', 'todo')]} />,
    makeClient({ ...ME, is_instance_admin: admin }),
  );
  return calls;
}

describe('TasksTab', () => {
  it('splits the tickets into now and queued and lets an admin manage tasks', async () => {
    const calls = setup(true);
    expect(await screen.findByText('Work RAD-1')).toBeInTheDocument();
    expect(screen.getByText('Work RAD-2')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('switch', { name: 'Turn on: Check main' }));
    fireEvent.change(screen.getByLabelText('When'), { target: { value: 'Fridays' } });
    fireEvent.change(screen.getByLabelText('What it does'), { target: { value: 'Ship' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() =>
      expect(calls.filter((c) => c.method !== 'GET').map((c) => [c.method, c.body])).toEqual([
        ['PATCH', { enabled: false }],
        ['POST', { trigger: 'Fridays', action: 'Ship' }],
      ]),
    );
  });

  it('shows the tasks read-only to everyone else', async () => {
    setup(false);
    expect(await screen.findByRole('switch', { name: 'Turn on: Check main' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Add' })).not.toBeInTheDocument();
  });
});
