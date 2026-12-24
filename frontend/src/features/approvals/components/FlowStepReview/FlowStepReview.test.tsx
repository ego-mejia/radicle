import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { FlowApproval } from '../../../../services/api/flowRuns';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { FlowStepReview } from '.';

const item = (status: string, question: string | null = null): FlowApproval =>
  ({
    ticket: 'PA-7',
    title: 'Pagos con tarjeta',
    flow: 'build-and-test',
    flow_name: 'Build and test',
    question,
    step: {
      number: 3,
      stage: 'ship',
      stage_name: 'Ship',
      gate: 'human',
      status,
      assignee: 'bolt',
      notice: '',
      minutes: null,
      tokens: null,
      outcome: 'Tests pass',
      summary: 'Deployed to staging',
      questions: [],
      decided_by: null,
      decision_note: '',
      created_at: '2026-12-23T09:00:00Z',
      started_at: '2026-12-23T09:00:00Z',
      finished_at: '2026-12-23T10:00:00Z',
      decided_at: null,
    },
  }) as FlowApproval;

describe('FlowStepReview', () => {
  it('shows what the agent delivered and sends it back with a note', async () => {
    const calls = mockFetch({
      'POST /api/v1/tickets/PA-7/flow-run/decide': { status: 200, body: {} },
    });
    renderWithProviders(<FlowStepReview item={item('approval')} />);
    expect(await screen.findByText('Flow stage to approve')).toBeInTheDocument();
    expect(screen.getByText('Ship · PA-7')).toBeInTheDocument();
    expect(screen.getByText('Deployed to staging')).toBeInTheDocument();
    expect(screen.getByText('Way out it took: Tests pass')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Note for the agent (optional)'), 'Add a rollback');
    await userEvent.click(screen.getByRole('button', { name: /Reject/ }));
    expect(await screen.findByText('Rejected.')).toBeInTheDocument();
    const sent = calls.find((c) => c.path.endsWith('/decide'));
    expect(sent?.body).toEqual({ approve: false, note: 'Add a rollback' });
  });

  it('answers an agent question so it goes on', async () => {
    const calls = mockFetch({
      'POST /api/v1/tickets/PA-7/flow-run/answer': { status: 200, body: {} },
    });
    renderWithProviders(<FlowStepReview item={item('asking', 'Postgres or SQLite?')} />);
    expect(await screen.findByText('Postgres or SQLite?')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Approve/ })).not.toBeInTheDocument();
    const send = screen.getByRole('button', { name: 'Send answer' });
    expect(send).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Your answer'), 'Postgres');
    await userEvent.click(send);
    expect(await screen.findByText('Answered. The agent goes on.')).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith('/answer'))?.body).toEqual({ answer: 'Postgres' });
  });
});
