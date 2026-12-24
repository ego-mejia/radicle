import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { OPEN_RADI } from '../../../assistant/lib/open';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { CommandPalette } from '.';

describe('CommandPalette', () => {
  it('opens Radi from ⌘K now that the sidebar has no Radi entry', async () => {
    mockFetch({ 'GET /api/v1/filters': { status: 200, body: [] } });
    const onClose = vi.fn();
    const radi = vi.fn();
    window.addEventListener(OPEN_RADI, radi);
    renderWithProviders(<CommandPalette onClose={onClose} />);
    await userEvent.type(await screen.findByRole('combobox'), 'radi');
    await userEvent.click(await screen.findByRole('option', { name: 'Talk to Radi' }));
    expect(radi).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalled();
    window.removeEventListener(OPEN_RADI, radi);
  });
});
