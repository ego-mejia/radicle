import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { composed, SAVED } from '../../test/fixtures';
import { NewViewView } from '.';

describe('NewViewView', () => {
  it('starts from a progress view and saves it with your blocks and name', async () => {
    const calls = mockFetch({
      'POST /api/v1/views/compose': (_, body) => ({ status: 200, body: composed(body) }),
      'POST /api/v1/views': { status: 201, body: SAVED },
    });
    const user = userEvent.setup();
    renderWithProviders(<NewViewView />);
    expect(await screen.findByText('drawn barlist')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Change its blocks' }));
    await user.click(screen.getByRole('button', { name: 'Take out Ranking' }));
    await waitFor(() => expect(screen.queryByText('drawn barlist')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Save view' }));
    const name = screen.getByRole('textbox', { name: 'Name' });
    expect(name).toHaveValue('My progress');
    await user.type(name, ' this week');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(calls.at(-1)?.path).toBe('/api/v1/views'));
    const sent = calls.at(-1)!.body as { title: string; blocks: { type: string }[] };
    expect(sent.title).toBe('My progress this week');
    expect(sent.blocks.map((b) => b.type)).toEqual(['tiles', 'bars', 'list']);
  });
});
