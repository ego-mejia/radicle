import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { FlowRunPanel } from '.';

const step = (number: number, stage_name: string, status: string, assignee: string | null) => ({
  number,
  stage: stage_name.toLowerCase(),
  stage_name,
  gate: 'automatic',
  status,
  assignee,
  notice: assignee ? '' : 'No agent with the role Release works in PA.',
  outcome: number === 2 ? 'Tests pass' : null,
  summary: '',
  questions: [],
  decided_by: null,
  decision_note: '',
  created_at: '2026-12-23T09:00:00Z',
  started_at: null,
  finished_at: null,
  decided_at: null,
});

describe('FlowRunPanel', () => {
  it('lists the latest run, stage by stage, read only', async () => {
    mockFetch({
      'GET /api/v1/tickets/PA-7/flow-runs': {
        status: 200,
        body: [
          {
            id: 'r1',
            ticket: 'PA-7',
            flow: 'build-and-test',
            flow_name: 'Build and test',
            version: 2,
            status: 'active',
            stage: 'ship',
            outcomes: [],
            brief: null,
            started_by: 'bolt',
            created_at: '2026-12-23T09:00:00Z',
            finished_at: null,
            steps: [
              step(1, 'Build', 'done', 'bolt'),
              step(2, 'Test', 'done', 'lupa'),
              step(3, 'Ship', 'ready', null),
            ],
          },
        ],
      },
    });
    renderWithProviders(<FlowRunPanel ticketKey="PA-7" />);
    const steps = await screen.findByRole('list', { name: 'Flow stages' });
    expect(within(steps).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('Build and test · v2')).toBeInTheDocument();
    expect(screen.getByText('@lupa · Tests pass')).toBeInTheDocument();
    expect(screen.getByText('No agent with the role Release works in PA.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See it live' })).toHaveAttribute(
      'href',
      '/flows/build-and-test?project=PA&ticket=PA-7',
    );
  });

  it('hides itself when the ticket never ran a flow', async () => {
    const calls = mockFetch({ 'GET /api/v1/tickets/PA-8/flow-runs': { status: 200, body: [] } });
    renderWithProviders(<FlowRunPanel ticketKey="PA-8" />);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(screen.queryByRole('heading', { name: 'Flow' })).not.toBeInTheDocument();
  });
});
