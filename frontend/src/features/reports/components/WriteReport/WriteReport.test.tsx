import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { WriteReport } from '.';

const estimate = { minutes: 2, minutes_max: 4, tokens: 60000, tokens_max: 120000 };
const closed = { id: 'closed', value: 1, unit: 'tickets', what: 'closed', query: null };

describe('WriteReport', () => {
  it('asks for the report of the last seven days', async () => {
    mockFetch({
      'GET /api/v1/folio/me': { status: 200, body: { role: 'member' } },
      'GET /api/v1/projects/PA/report-numbers': {
        status: 200,
        body: { start: null, end: null, items: [closed] },
      },
      'GET /api/v1/folio/reports': {
        status: 200,
        body: {
          items: [],
          waiting: [],
          unwritten: [],
          project_estimate: estimate,
          ticket_estimate: estimate,
        },
      },
    });
    renderWithProviders(<WriteReport project="PA" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Write a report' }));
    const dialog = await screen.findByRole('dialog', { name: 'Write how PA is going' });
    expect(await within(dialog).findByText('ticket closed in those days')).toBeVisible();
    expect(within(dialog).getByText('~2 min')).toBeVisible();
    expect(within(dialog).getByRole('button', { name: 'Copy the prompt' })).toBeEnabled();
  });

  it('is not there without access to Docs', async () => {
    const calls = mockFetch({
      'GET /api/v1/folio/me': { status: 403, body: { status: 403, detail: 'no', errors: [] } },
    });
    renderWithProviders(<WriteReport project="PA" />);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(screen.queryByRole('button')).toBeNull();
  });
});
