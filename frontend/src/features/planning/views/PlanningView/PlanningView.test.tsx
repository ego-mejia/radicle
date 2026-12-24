import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeClient, mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { PlanningView } from '.';

const project = (key: string, name: string) => ({ key, name, role: 'member', archived: false });
const sprint = (id: string, project_key: string, name: string) => ({
  id,
  project_key,
  board_id: `board-${project_key}`,
  board_name: 'Scrum',
  name,
  goal: null,
  state: 'active',
  start_date: '2026-12-21',
  end_date: '2027-01-01',
  ticket_count: 2,
  done_count: 1,
  estimate_hours: 8,
  remaining_hours: 4,
});
const PLAN = {
  projects: [],
  milestones: [],
  sprints: [sprint('s1', 'RAD', 'Ola 2'), sprint('s2', 'VG', 'Pagos')],
};

function setup(path: string) {
  const calls = mockFetch({
    'GET /api/v1/projects': {
      status: 200,
      body: { items: [project('RAD', 'Radicle'), project('VG', 'VitaeGap')] },
    },
    'GET /api/v1/planning': { status: 200, body: PLAN },
  });
  renderWithProviders(<PlanningView />, makeClient(), path);
  return () => calls.filter((c) => c.path.startsWith('/api/v1/planning')).map((c) => c.path);
}

describe('PlanningView', () => {
  it('shows the plan of every project by default', async () => {
    const planning = setup('/planning');
    expect(await screen.findByRole('link', { name: 'Ola 2' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pagos' })).toBeInTheDocument();
    expect(screen.getByText(/All your projects/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
    expect(planning()).toEqual(['/api/v1/planning']);
  });

  it('asks only for the projects in the URL, ignoring the ones you cannot see', async () => {
    const planning = setup('/planning?p=vg,SECRET');
    expect(await screen.findByText(/^VitaeGap\./)).toBeInTheDocument();
    await screen.findByRole('link', { name: 'Pagos' });
    expect(planning()).toEqual(['/api/v1/planning?projects=VG']);
  });

  it('keeps what you pick in the URL', async () => {
    const planning = setup('/planning?p=VG');
    const vg = await screen.findByRole('button', { name: /VG VitaeGap/ });
    expect(vg).toHaveAttribute('aria-pressed', 'true');
    // Both chosen is every project, so it goes back to All.
    fireEvent.click(screen.getByRole('button', { name: /RAD Radicle/ }));
    await screen.findByText(/All your projects/);
    expect(planning()).toContain('/api/v1/planning');
    fireEvent.click(screen.getByRole('button', { name: /RAD Radicle/ }));
    expect(await screen.findByText(/^Radicle\./)).toBeInTheDocument();
    expect(planning()).toContain('/api/v1/planning?projects=RAD');
  });
});
