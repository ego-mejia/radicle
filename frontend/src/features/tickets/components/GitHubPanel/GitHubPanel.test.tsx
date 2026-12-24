import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TicketGitHub } from '../../../../services/api/github';
import { TICKET } from '../../../../test/fixtures';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { ISSUE, PR } from '../../../github/test/fixtures';
import { GitHubPanel } from '.';

const URL = '/api/v1/tickets/PA-4/github';
const FOUND: TicketGitHub = {
  items: [PR],
  repos: [{ repo: 'shop', full_name: 'monica/shop', private: false, login: 'monica' }],
  draft: { title: 'API de pagos', body: 'Integrar cobro.\n\nRadicle: PA-4' },
};

describe('GitHubPanel', () => {
  it('opens an issue after showing what goes out and who reads it', async () => {
    const calls = mockFetch({
      [`GET ${URL}`]: { status: 200, body: FOUND },
      [`POST ${URL}/issues`]: { status: 201, body: { ...FOUND, items: [PR, ISSUE] } },
    });
    renderWithProviders(<GitHubPanel ticket={TICKET} canEdit />);
    expect(await screen.findByRole('link', { name: /#91 Keep the coupon/ })).toHaveAttribute(
      'href',
      PR.url,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open an issue on GitHub' }));
    expect(await screen.findByRole('note')).toHaveTextContent('monica/shop is public');
    expect(screen.getByLabelText('Text')).toHaveValue(FOUND.draft!.body);
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Payments API' } });
    expect(calls.every((c) => c.method === 'GET')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Publish issue' }));
    expect(await screen.findByText('Issue #90 is open and linked.')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      repo: 'shop',
      title: 'Payments API',
      body: FOUND.draft!.body,
    });
  });

  it('links one that exists and removes a link', async () => {
    const calls = mockFetch({
      [`GET ${URL}`]: { status: 200, body: FOUND },
      'GET /api/v1/projects/PA/github/items': {
        status: 200,
        body: { items: [ISSUE], next_cursor: null },
      },
      [`POST ${URL}`]: { status: 200, body: FOUND },
      [`DELETE ${URL}/shop/91`]: { status: 204, body: undefined },
    });
    renderWithProviders(<GitHubPanel ticket={TICKET} canEdit />);
    fireEvent.click(await screen.findByRole('button', { name: 'Link an existing one' }));
    fireEvent.click(await screen.findByRole('button', { name: /The cart loses its coupon/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ repo: 'shop', number: 90 });
    fireEvent.click(screen.getByRole('button', { name: 'Remove #91 from the ticket' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
  });

  it('never offers to publish a restricted ticket, and hides without GitHub', async () => {
    mockFetch({ [`GET ${URL}`]: { status: 200, body: { ...FOUND, draft: null } } });
    const first = renderWithProviders(<GitHubPanel ticket={TICKET} canEdit />);
    expect(await screen.findByRole('button', { name: 'Link an existing one' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open an issue on GitHub' })).toBeNull();
    first.unmount();
    const calls = mockFetch({
      [`GET ${URL}`]: { status: 200, body: { items: [], repos: [], draft: null } },
    });
    renderWithProviders(<GitHubPanel ticket={TICKET} canEdit />);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(screen.queryByRole('heading', { name: 'GitHub' })).toBeNull();
  });
});
