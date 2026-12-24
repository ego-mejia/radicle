import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { FlowRunRow } from '../../../../services/api/flowRuns';
import { makeClient, mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { cause } from '../../test/fixtures';
import { FlowRuns } from '.';

const stages = [
  { key: 'build', name: 'Build' },
  { key: 'test', name: 'Test' },
];
const row = (number: number, over: Partial<FlowRunRow> = {}): FlowRunRow => ({
  id: `r${number}`,
  ticket: `PA-${number}`,
  title: `Ticket ${number}`,
  flow: 'ship',
  flow_name: 'Ship a feature',
  assignee: null,
  status: 'done',
  stage: null,
  started_by: 'luis',
  created_at: '2026-12-24T09:00:00Z',
  finished_at: '2026-12-24T10:00:00Z',
  trigger: cause(),
  minutes: 38,
  tokens: 71_000,
  stages,
  steps: [
    { stage: 'build', status: 'done' },
    { stage: 'test', status: 'done' },
  ],
  ...over,
});

function setup(pages: Record<string, { items: FlowRunRow[]; next_cursor: string | null }>) {
  mockFetch({
    'GET /api/v1/flow-runs': (request) => ({
      status: 200,
      body: pages[new globalThis.URL(request.url).searchParams.get('cursor') ?? ''],
    }),
  });
  renderWithProviders(<FlowRuns slug="ship" project="PA" />, makeClient());
}
const line = (text: string) => screen.findByRole('row', { name: new RegExp(text) });

describe('the runs of a flow', () => {
  it('say what started each one, how far it got and what it took', async () => {
    setup({
      '': {
        items: [
          row(9, {
            status: 'active',
            stage: 'test',
            finished_at: null,
            trigger: cause({ kind: 'github.pr_opened', number: 94 }),
            minutes: null,
            tokens: null,
            steps: [
              { stage: 'build', status: 'done' },
              { stage: 'test', status: 'ready' },
            ],
          }),
          row(8, { trigger: cause({ kind: 'schedule', every: 'mon', at: '09:00' }) }),
          row(7),
        ],
        next_cursor: null,
      },
    });
    const now = within(await line('PA-9'));
    expect(now.getByText('PR opened #94')).toBeInTheDocument();
    expect(now.getByText('To take')).toBeInTheDocument();
    expect(now.getByRole('img', { name: '1 of 2 steps in green' })).toBeInTheDocument();
    expect(now.getAllByText('—')).toHaveLength(2);
    expect(now.getByRole('link')).toHaveAttribute(
      'href',
      '/flows/ship?project=PA&ticket=PA-9&run=r9',
    );
    expect(await line('PA-8')).toHaveTextContent('Every Monday, 9:00');
    const byHand = await line('PA-7');
    expect(byHand).toHaveTextContent('By hand · @luis');
    expect(byHand).toHaveTextContent('38m');
    expect(byHand).toHaveTextContent('71K');
  });

  it('go on in the next page', async () => {
    setup({
      '': { items: [row(9)], next_cursor: 'next' },
      next: { items: [row(3)], next_cursor: null },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'See more' }));
    expect(await line('PA-3')).toBeInTheDocument();
    expect(await line('PA-9')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'See more' })).toBeNull();
  });

  it('say how to have the first one', async () => {
    setup({ '': { items: [], next_cursor: null } });
    expect(await screen.findByText('This flow has not run yet')).toBeInTheDocument();
  });
});
