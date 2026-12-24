import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../test/renderWithProviders';
import { MobileBar } from '.';

describe('MobileBar', () => {
  it('has To approve with its count, Planning, Tickets and More, and no Radi', async () => {
    mockFetch({
      'GET /api/v1/agents': { status: 200, body: [] },
      'GET /api/v1/skills': {
        status: 200,
        body: [
          {
            slug: 'jira',
            name: 'Jira',
            latest: { number: 1, status: 'in_review', created_at: '2026-12-19T09:00:00Z' },
          },
        ],
      },
      'GET /api/v1/folio/me': { status: 404, body: {} },
    });
    const onMore = vi.fn();
    renderWithProviders(<MobileBar onMore={onMore} />);
    // The bar only shows on phones; jsdom is wide, so its items are hidden.
    const bar = await screen.findByLabelText('Bottom navigation');
    expect(
      await within(bar).findByRole('link', { name: '1 To approve', hidden: true }),
    ).toHaveAttribute('href', '/approvals');
    expect(within(bar).getByRole('link', { name: 'Planning', hidden: true })).toHaveAttribute(
      'href',
      '/planning',
    );
    expect(within(bar).getByRole('link', { name: 'Tickets', hidden: true })).toHaveAttribute(
      'href',
      '/tickets',
    );
    // Radi floats above the bar in its own button (RAD-185).
    expect(
      within(bar).queryByRole('button', { name: 'Radi', hidden: true }),
    ).not.toBeInTheDocument();
    await userEvent.click(within(bar).getByRole('button', { name: 'More', hidden: true }));
    expect(onMore).toHaveBeenCalled();
  });
});
