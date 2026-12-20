import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders, makeClient } from '../../../../test/renderWithProviders';
import { TicketsView } from '.';

const TICKET = {
  key: 'RAD-1',
  title: 'Crear proyecto con sus áreas',
  type: 'task',
  status: 'To Do',
  category: 'todo',
  priority: 'high',
  assignee: null,
  area: 'Plataforma',
  milestone: null,
  tags: [],
  blocked: false,
  due_date: null,
  created_at: '2026-12-20T10:00:00Z',
  updated_at: '2026-12-20T10:00:00Z',
};

const queryOf = (path: string) => new URLSearchParams(path.split('?')[1]).get('q') ?? '';

function setup(path: string, items: unknown[]) {
  const calls = mockFetch({
    'GET /api/v1/tickets': { status: 200, body: { total: items.length, items, next_cursor: null } },
  });
  renderWithProviders(<TicketsView />, makeClient(), path);
  return calls;
}

describe('TicketsView', () => {
  it('lists the open tickets of every project', async () => {
    const calls = setup('/tickets', [TICKET]);
    expect(await screen.findByText('Crear proyecto con sus áreas')).toBeInTheDocument();
    expect(screen.getByText('1 open ticket')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'All open' })).toHaveAttribute('aria-selected', 'true');
    expect(calls.some((c) => queryOf(c.path).startsWith('category != done'))).toBe(true);
  });

  it('shows only mine with scope=mine', async () => {
    const calls = setup('/tickets?scope=mine', []);
    expect(await screen.findByText('Nothing assigned to you')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Mine' })).toHaveAttribute('aria-selected', 'true');
    expect(calls.some((c) => queryOf(c.path).includes('currentUser()'))).toBe(true);
  });
});
