import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Agent } from '../../../../services/api/agents';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { SproutPicker } from '.';

const BOLT = { handle: 'bolt', display_name: 'Bolt', color: '#F0A33A', sprout: 'bolt' } as Agent;

describe('SproutPicker', () => {
  it('shows the six sprouts with the current one checked and saves a new pick', async () => {
    const calls = mockFetch({
      'PATCH /api/v1/agents/bolt': { status: 200, body: { ...BOLT, sprout: 'feather' } },
    });
    renderWithProviders(<SproutPicker agent={BOLT} />);
    const group = await screen.findByRole('radiogroup', { name: 'Sprout' });
    expect(group.querySelectorAll('[role="radio"]')).toHaveLength(6);
    expect(screen.getByRole('radio', { name: 'Bolt' })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('radio', { name: 'Feather' }));
    await waitFor(() =>
      expect(calls).toContainEqual({
        method: 'PATCH',
        path: '/api/v1/agents/bolt',
        body: { sprout: 'feather' },
      }),
    );
    expect(await screen.findByText("Bolt's sprout: Feather")).toBeInTheDocument();
  });

  it('says why when the server refuses', async () => {
    mockFetch({
      'PATCH /api/v1/agents/bolt': {
        status: 403,
        body: { status: 403, detail: 'Only an instance admin can change agents.', errors: [] },
      },
    });
    renderWithProviders(<SproutPicker agent={BOLT} />);
    fireEvent.click(await screen.findByRole('radio', { name: 'Fan' }));
    expect(await screen.findByText(/Only an instance admin/)).toBeInTheDocument();
  });
});
