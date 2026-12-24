import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { SUMMARY } from '../../test/fixtures';
import { CustomViewsView } from '.';

const LIST = 'GET /api/v1/views';

describe('CustomViewsView', () => {
  it('lists your views and the ones shared with you', async () => {
    const items = [
      { ...SUMMARY, shared_with: [{ kind: 'project', name: 'PA', label: 'ProyectoA' }] },
      {
        ...SUMMARY,
        id: 'v2',
        title: 'Launch',
        mine: false,
        owner: { handle: 'monica', display_name: 'Mónica', kind: 'human' },
      },
    ];
    mockFetch({ [LIST]: { status: 200, body: { items } } });
    renderWithProviders(<CustomViewsView />);
    const mine = await screen.findByRole('link', { name: /My progress/ });
    expect(mine).toHaveAttribute('href', '/views/v1');
    expect(mine).toHaveTextContent('Shared with 1');
    expect(screen.getByRole('link', { name: /Launch/ })).toHaveTextContent('Made by Mónica');
    expect(screen.getAllByRole('img', { name: 'Figures, Ticket list, Note' })).toHaveLength(2);
  });

  it('turns what you want to see into a prompt for your Claude', async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    mockFetch({ [LIST]: { status: 200, body: { items: [] } } });
    renderWithProviders(<CustomViewsView />);
    expect(await screen.findByText('You have no views yet')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Ask your Claude for a view' }), 'My week');
    await user.click(screen.getByRole('button', { name: 'Copy prompt' }));
    expect(write.mock.lastCall![0]).toMatch(/view of this: My week[^]*compose_view[^]*save_view/);
    expect(await screen.findByText('Copied. Paste it in your Claude.')).toBeInTheDocument();
  });
});
