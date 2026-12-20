import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { OPEN_RADI } from '../../../features/assistant/lib/open';
import { mockFetch, renderWithProviders } from '../../../test/renderWithProviders';
import { MobileBar } from '.';

describe('MobileBar', () => {
  it('has To approve with its count, Radi, Planning, Tickets and More', async () => {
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
    const radi = vi.fn();
    window.addEventListener(OPEN_RADI, radi);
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
    await userEvent.click(within(bar).getByRole('button', { name: 'Radi', hidden: true }));
    expect(radi).toHaveBeenCalled();
    await userEvent.click(within(bar).getByRole('button', { name: 'More', hidden: true }));
    expect(onMore).toHaveBeenCalled();
    window.removeEventListener(OPEN_RADI, radi);
  });
});
