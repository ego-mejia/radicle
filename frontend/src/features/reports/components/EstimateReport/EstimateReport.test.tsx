import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../../../i18n';
import type { ReportData } from '../../../../services/api/types';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import { EstimateReport } from '.';

const row = (area: string, tickets: number, expected: number, real: number, times: number) => ({
  area,
  tickets,
  expected_minutes: expected,
  real_minutes: real,
  times_normal: times,
});

const report = (more: Record<string, unknown> = {}): ReportData => ({
  type: 'estimates',
  title: 'Estimated against real',
  columns: ['area', 'tickets', 'expected_minutes', 'real_minutes', 'times_normal'],
  rows: [row('Fixes', 1, 30, 90, 3), row('Docs', 12, 35, 49, 1.4), row('API', 8, 40, 32, 0.8)],
  summary: {
    measured: 21,
    without_time: 4,
    minutes_per_hour: 6.2,
    worst: [
      { key: 'PA-9', title: 'Library', estimated_hours: 12, real_minutes: 210, times_normal: 3.4 },
    ],
    calibration: {
      source: 'project',
      tickets: 21,
      sample: [{ hours: 2, likely: 12, most: 27 }],
    },
    ...more,
  },
});

describe('EstimateReport', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('says what takes longer, the worst cases and the minutes with agents', async () => {
    renderWithProviders(<EstimateReport report={report()} />);
    const groups = await screen.findByRole('region', { name: 'By area' });
    expect(within(groups).getByText('49m')).toBeInTheDocument();
    expect(within(groups).getByText('normal: 35m')).toBeInTheDocument();
    // One ticket says nothing: Docs is the slowest, not Fixes.
    expect(screen.getByText('Docs, the slowest')).toBeInTheDocument();
    expect(screen.getByText('API, the fastest')).toBeInTheDocument();
    expect(within(groups).getByText(/fewer than 5 tickets/)).toBeInTheDocument();
    expect(screen.getByText(/4 tickets closed without a time/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PA-9' })).toHaveAttribute('href', '/t/PA-9');
    expect(screen.getByText('12 h estimated, took 3h 30m')).toBeInTheDocument();
    const minutes = screen.getByRole('region', { name: 'What an estimate takes with agents' });
    expect(within(minutes).getByText('~12m')).toBeInTheDocument();
    expect(within(minutes).getByText('From 21 closed tickets of this project.')).toBeVisible();
  });

  it('says when the numbers come from the starting point', async () => {
    const starting = { source: 'starting', tickets: 15, sample: [] };
    renderWithProviders(<EstimateReport report={report({ worst: [], calibration: starting })} />);
    expect(await screen.findByText(/Radicle's starting point, from 15 tickets/)).toBeVisible();
    expect(screen.queryByText('The ones that ran over the most')).not.toBeInTheDocument();
  });
});
