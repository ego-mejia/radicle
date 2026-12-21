import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { SproutFigure } from '.';

describe('SproutFigure', () => {
  it('draws the stored sprout in the given color', async () => {
    renderWithProviders(<SproutFigure color="#F0A33A" sprout="bolt" label="Bolt" />);
    const figure = await screen.findByRole('img', { name: 'Bolt' });
    expect(figure).toHaveAttribute('data-sprout', 'bolt');
    expect(figure.innerHTML).toContain('viewBox="9 4 82 82"');
    // The body gradient starts from the agent's color mixed with white.
    expect(figure.innerHTML).toContain('stop-color="#F4BD71"');
  });

  it('lets the role suggest the sprout when none is stored', async () => {
    const { container } = renderWithProviders(<SproutFigure color="#9478E6" role="Docs" />);
    await waitFor(() => expect(container.querySelector('[data-sprout]')).not.toBeNull());
    const figure = container.querySelector('[data-sprout]')!;
    expect(figure).toHaveAttribute('data-sprout', 'feather');
    expect(figure).toHaveAttribute('aria-hidden', 'true');
  });
});
