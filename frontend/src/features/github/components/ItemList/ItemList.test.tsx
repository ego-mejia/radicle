import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TICKET } from '../../../../test/fixtures';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { ISSUE, PR } from '../../test/fixtures';
import { ItemList } from '.';

const ITEMS = '/api/v1/projects/PA/github/items';
const page = (items: unknown[], next_cursor: string | null = null) => ({
  status: 200,
  body: { items, next_cursor },
});

describe('ItemList', () => {
  it('shows each one with its state, its branch and its ticket', async () => {
    mockFetch({ [`GET ${ITEMS}`]: page([ISSUE, PR]) });
    renderWithProviders(<ItemList project="PA" filter={{}} manyRepos={false} canLink={false} />);
    const pr = (await screen.findByRole('link', { name: /Keep the coupon/ })).closest('tr')!;
    expect(within(pr).getByText('Merged')).toBeInTheDocument();
    expect(within(pr).getByText(/#91 · monica · fix\/pa-4-coupon/)).toBeInTheDocument();
    expect(within(pr).getByRole('link', { name: 'PA-4' })).toHaveAttribute('href', '/t/PA-4');
    expect(screen.queryByRole('button', { name: /Link #/ })).toBeNull();
  });

  it('links one to a ticket found by its number', async () => {
    const calls = mockFetch({
      [`GET ${ITEMS}`]: page([ISSUE]),
      'GET /api/v1/tickets': page([TICKET]),
      'POST /api/v1/tickets/PA-4/github': { status: 200, body: {} },
    });
    renderWithProviders(<ItemList project="PA" filter={{}} manyRepos canLink />);
    fireEvent.click(await screen.findByRole('button', { name: 'Link #90 to a ticket' }));
    fireEvent.change(await screen.findByLabelText('Search by key or title'), {
      target: { value: 'pa-4' },
    });
    await waitFor(() =>
      expect(calls.some((c) => c.path.includes(`q=${encodeURIComponent('key = PA-4')}`))).toBe(
        true,
      ),
    );
    fireEvent.click(await screen.findByRole('button', { name: /API de pagos/ }));
    expect(await screen.findByText('#90 is linked to PA-4.')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ repo: 'shop', number: 90 });
  });

  it('brings more when asked, and says when there is nothing', async () => {
    mockFetch({
      [`GET ${ITEMS}`]: (request) =>
        new URL(request.url).searchParams.get('cursor') ? page([PR]) : page([ISSUE], '50'),
    });
    const first = renderWithProviders(
      <ItemList project="PA" filter={{ kind: 'issue' }} manyRepos={false} canLink={false} />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('Keep the coupon')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    first.unmount();
    mockFetch({ [`GET ${ITEMS}`]: page([]) });
    renderWithProviders(<ItemList project="PA" filter={{}} manyRepos={false} canLink={false} />);
    expect(await screen.findByText('No issues or PRs match these filters.')).toBeInTheDocument();
  });
});
