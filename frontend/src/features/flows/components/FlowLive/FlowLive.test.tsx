import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { FlowRunDetail } from '../../../../services/api/flowRuns';
import { flowRunKeys } from '../../../../services/api/flowRuns';
import { makeClient, mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { cause, detail, line, runStep } from '../../test/fixtures';
import { FlowLive } from '.';

const run = (...steps: FlowRunDetail['steps']): FlowRunDetail => ({
  id: 'r1',
  ticket: 'PA-4',
  title: 'Charge the rent',
  flow: 'ship',
  flow_name: 'Ship a feature',
  version: 1,
  status: 'active',
  stage: steps.at(-1)!.stage,
  outcomes: ['out'],
  brief: null,
  started_by: 'luis',
  created_at: '2026-12-24T09:00:00Z',
  finished_at: null,
  trigger: cause({ kind: 'github.push', branch: 'main' }),
  minutes: 38,
  tokens: 71_000,
  steps,
  definition: line('Build', 'Test', 'Ship'),
});

function setup(first: FlowRunDetail | null, flow?: object, map?: string) {
  let now = first;
  const calls = mockFetch({
    'GET /api/v1/agents': { status: 200, body: [] },
    'GET /api/v1/skills': { status: 200, body: [] },
    'GET /api/v1/tickets/PA-4/flow-runs': () => ({ status: 200, body: now ? [now] : [] }),
    'GET /api/v1/flow-runs/r1': () => ({ status: 200, body: now }),
    'GET /api/v1/flows/ship/prompt': { status: 200, body: { text: 'Work on PA-4' } },
    ...(flow && {
      'GET /api/v1/flows/ship': { status: 200, body: flow },
      'GET /api/v1/flows/ship/versions/1': {
        status: 200,
        body: { number: 1, definition: line('Build', 'Test') },
      },
      'GET /api/v1/tickets/PA-4': { status: 200, body: { key: 'PA-4', title: 'Charge the rent' } },
    }),
    'GET /api/v1/flow-approvals': () => {
      const step = now?.steps.at(-1);
      const waits = step?.status === 'approval';
      return { status: 200, body: waits ? [{ ...now, step, question: null }] : [] };
    },
    'POST /api/v1/tickets/PA-4/flow-run/decide': () => {
      now = run(runStep(1, 'build', 'done'), runStep(2, 'test', 'done'), runStep(3, 'ship'));
      return { status: 200, body: now };
    },
  });
  const client = makeClient();
  renderWithProviders(<FlowLive slug="ship" ticket="PA-4" map={map} />, client);
  return {
    calls,
    /** What your Claude did over MCP, seen at the next look. */
    moves: async (to: FlowRunDetail) => {
      now = to;
      await act(() => client.refetchQueries({ queryKey: flowRunKeys.ticket('PA-4') }));
    },
  };
}
const node = (name: string) => screen.findByRole('group', { name });

describe('a ticket going through a flow', () => {
  it('turns green step by step, and is only to look at', async () => {
    const { moves } = setup(run(runStep(1, 'build', 'running')));
    expect(await node('Build')).toHaveTextContent('Working');
    expect(screen.getByText(/steps in green/)).toHaveTextContent('0 of 3 steps in green');
    // What started it, and what it has taken.
    expect(screen.getByText('Push to main · 38m of work · 71K tokens')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Start/ })).toBeDisabled();
    await moves(run(runStep(1, 'build', 'done', 'The branch is ready.'), runStep(2, 'test')));
    await waitFor(async () => expect(await node('Build')).toHaveTextContent('Done'));
    expect(await node('Test')).toHaveTextContent('Next');
    expect(screen.getByText(/steps in green/)).toHaveTextContent('1 of 3 steps in green');
    expect(screen.getByRole('list', { name: 'Flow stages' })).toHaveTextContent(
      'The branch is ready.',
    );
    expect(screen.getByRole('button', { name: 'Add a step after Build' })).toBeDisabled();
  });

  it('is approved right there, with a note', async () => {
    const { calls } = setup(
      run(runStep(1, 'build', 'done'), runStep(2, 'test', 'approval', 'All pass.')),
    );
    expect(await node('Test')).toHaveTextContent('Waits in To approve');
    fireEvent.change(await screen.findByLabelText('Note for the agent (optional)'), {
      target: { value: 'Go' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Approve/ }));
    await waitFor(async () => expect(await node('Test')).toHaveTextContent('Done'));
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ approve: true, note: 'Go' });
    expect(screen.queryByRole('button', { name: /Approve/ })).toBeNull();
  });

  it('shows its steps before it starts, and goes back to the map', async () => {
    setup(null, detail(line('Build', 'Test')), 'V1');
    expect(await screen.findByText('2 steps, not started')).toBeInTheDocument();
    expect(await screen.findByText('Charge the rent')).toBeInTheDocument();
    expect(await node('Test')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Map of V1' })).toHaveAttribute(
      'href',
      '/planning?tab=canvas&m=PA%2FV1',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const dialog = within(await screen.findByRole('dialog'));
    // The ticket is known: it only asks what changes for it.
    expect(dialog.getByLabelText('Ticket')).toHaveValue('PA-4');
    expect(dialog.queryByLabelText('On a new ticket')).toBeNull();
  });

  it('gives the prompt until it starts, and then shows it', async () => {
    const { moves } = setup(null);
    expect(await screen.findByText('PA-4 does not follow this flow yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy as prompt' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByLabelText('The prompt')).toHaveTextContent('Work on PA-4');
    expect(within(dialog).queryByLabelText('Ticket')).toBeNull();
    await moves(run(runStep(1, 'build')));
    // Behind the open dialog.
    const build = await screen.findByRole('group', { name: 'Build', hidden: true });
    expect(build).toHaveTextContent('Next');
  });
});
