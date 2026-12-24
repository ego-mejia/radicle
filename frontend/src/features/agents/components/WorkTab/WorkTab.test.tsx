import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../../../i18n';
import {
  makeClient,
  ME,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import { tabsOf } from '../../lib/tabs';
import { WorkTab } from '.';

const report = (measured: number) => ({
  type: 'estimates',
  title: 'Estimated against real',
  columns: ['area', 'tickets', 'expected_minutes', 'real_minutes', 'times_normal'],
  rows: [],
  summary: {
    measured,
    without_time: 0,
    minutes_per_hour: 6,
    worst: [],
    calibration: { source: 'project', tickets: measured, sample: [] },
  },
});
const project = (key: string, name: string) => ({ ...(ME.projects ?? [])[0]!, key, name });

describe('WorkTab', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('reads one project at a time, grouped as you ask', async () => {
    const calls = mockFetch({ 'GET /api/v1/reports/estimates': { status: 200, body: report(9) } });
    const projects = [project('PA', 'Shop'), project('PB', 'Blog')];
    renderWithProviders(<WorkTab handle="rayo" />, makeClient({ ...ME, projects }));
    expect(await screen.findByText('From 9 closed tickets of this project.')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Project' }), 'PB');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Group by' }), 'tag');
    await screen.findByText('From 9 closed tickets of this project.');
    expect(calls.at(-1)?.path).toContain('project=PB');
    expect(calls.at(-1)?.path).toContain('by=tag');
  });

  it('says what to do when nothing has been measured', async () => {
    mockFetch({ 'GET /api/v1/reports/estimates': { status: 200, body: report(0) } });
    renderWithProviders(
      <WorkTab handle="rayo" />,
      makeClient({ ...ME, projects: [project('PA', 'Shop')] }),
    );
    expect(await screen.findByText(/No closed ticket has an estimate and a time/)).toBeVisible();
  });

  it('is only for the agents that have it', () => {
    expect(tabsOf({ builtin: true, handle: 'rayo' })[0]).toBe('work');
    expect(tabsOf({ builtin: true, handle: 'lupa' })[0]).toBe('work');
    expect(tabsOf({ builtin: false, handle: 'rayo' })[0]).toBe('prompt');
    expect(tabsOf({ builtin: true, handle: 'atlas' })[0]).toBe('work');
    expect(tabsOf({ builtin: true, handle: 'pluma' })[0]).toBe('work');
    expect(tabsOf({ builtin: true, handle: 'pixel' })[0]).toBe('work');
    expect(tabsOf({ builtin: true, handle: 'someone' })[0]).toBe('prompt');
  });
});
