import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import type { PlanningMilestone } from '../../../../services/api/types';
import { projectTones } from '../../lib/projects';
import { Roadmap } from '.';

const V020: PlanningMilestone = {
  project_key: 'RAD',
  name: 'v0.2.0',
  status: 'open',
  target_date: '2026-12-31',
  start_date: '2026-12-01',
  end_date: '2026-12-31',
  forecast_date: null,
  state: 'no_forecast',
  tickets: 4,
  done: 1,
  percent_by_count: 25,
  percent_by_hours: 0,
};
const PAGOS = { ...V020, project_key: 'VG', name: 'Pagos', target_date: null, end_date: null };

describe('Roadmap', () => {
  it('draws one bar per milestone, with its project, dates and progress', async () => {
    renderWithProviders(
      <Roadmap milestones={[V020, PAGOS]} tones={projectTones(['RAD', 'VG'])} today="2026-12-23" />,
    );
    const bar = await screen.findByRole('link', { name: /RAD · v0\.2\.0: .* 25% done/ });
    expect(bar).toHaveAttribute('href', '/p/RAD/milestones');
    expect(bar.getAttribute('style')).toMatch(/left: [\d.]+%; width: [\d.]+%/);
    expect(screen.getByRole('link', { name: /VG · Pagos: .* to No date/ })).toBeInTheDocument();
    expect(screen.getByText('v0.2.0')).toBeInTheDocument();
    expect(screen.getByText(/The lime line is today/)).toBeInTheDocument();
  });

  it('says so when the projects have no milestones', async () => {
    renderWithProviders(<Roadmap milestones={[]} tones={new Map()} today="2026-12-23" />);
    expect(await screen.findByText('No milestones in these projects')).toBeInTheDocument();
  });
});
