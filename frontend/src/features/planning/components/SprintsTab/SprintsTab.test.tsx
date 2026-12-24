import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import type { PlanningSprint } from '../../../../services/api/types';
import { projectTones } from '../../lib/projects';
import { SprintsTab } from '.';

const SPRINT: PlanningSprint = {
  id: 's1',
  project_key: 'VG',
  board_id: 'b1',
  board_name: 'Scrum',
  name: 'Sprint 4',
  goal: null,
  state: 'active',
  start_date: '2026-12-21',
  end_date: '2027-01-01',
  ticket_count: 6,
  done_count: 2,
  estimate_hours: 20,
  remaining_hours: 12,
};

describe('SprintsTab', () => {
  it('shows active and next sprints with their project and board', async () => {
    const next = { ...SPRINT, id: 's2', name: 'Sprint 5', state: 'future' as const };
    renderWithProviders(
      <SprintsTab sprints={[SPRINT, next]} tones={projectTones(['RAD', 'VG'])} />,
    );
    expect(await screen.findByRole('link', { name: 'Sprint 4' })).toHaveAttribute(
      'href',
      '/p/VG/backlog?board=b1',
    );
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('Next')).toBeInTheDocument();
    expect(screen.getAllByText('2 of 6')).toHaveLength(2);
    expect(screen.getAllByText('12 h')).toHaveLength(2);
  });

  it('says so when there are no open sprints', async () => {
    renderWithProviders(<SprintsTab sprints={[]} tones={new Map()} />);
    expect(await screen.findByText('No active or upcoming sprints')).toBeInTheDocument();
  });
});
