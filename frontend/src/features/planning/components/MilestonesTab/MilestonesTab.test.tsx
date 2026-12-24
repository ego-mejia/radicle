import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import type { PlanningMilestone } from '../../../../services/api/types';
import { projectTones } from '../../lib/projects';
import { MilestonesTab } from '.';

const MILESTONE: PlanningMilestone = {
  project_key: 'RAD',
  name: 'v0.2.0',
  status: 'open',
  target_date: '2026-12-31',
  start_date: '2026-12-01',
  end_date: '2026-12-31',
  forecast_date: '2027-01-05',
  state: 'at_risk',
  tickets: 4,
  done: 1,
  percent_by_count: 25,
  percent_by_hours: 30,
};

describe('MilestonesTab', () => {
  it('shows each milestone with its project, progress and forecast', async () => {
    const closed = { ...MILESTONE, project_key: 'VG', name: 'Pagos', status: 'closed' as const };
    renderWithProviders(
      <MilestonesTab milestones={[MILESTONE, closed]} tones={projectTones(['RAD', 'VG'])} />,
    );
    expect(await screen.findByRole('link', { name: 'v0.2.0' })).toHaveAttribute(
      'href',
      '/p/RAD/milestones',
    );
    expect(screen.getByRole('progressbar', { name: 'v0.2.0' })).toHaveAttribute(
      'aria-valuenow',
      '25',
    );
    expect(screen.getAllByText('1 of 4')).toHaveLength(2);
    expect(screen.getAllByText(/At risk/)).toHaveLength(2);
    expect(screen.getByText('VG')).toBeInTheDocument();
    expect(screen.getByText('Closed')).toBeInTheDocument();
  });

  it('says so when the projects have no milestones', async () => {
    renderWithProviders(<MilestonesTab milestones={[]} tones={new Map()} />);
    expect(await screen.findByText('No milestones in these projects')).toBeInTheDocument();
  });
});
