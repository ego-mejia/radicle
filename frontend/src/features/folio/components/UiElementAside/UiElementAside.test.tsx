import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import { BUTTON } from '../UiElementView/testElement';
import { UiElementAside } from '.';

describe('UiElementAside', () => {
  it('says when to use it, when not, and how an agent asks for it', async () => {
    renderWithProviders(<UiElementAside element={BUTTON} />);
    const use = await screen.findByRole('region', { name: 'When to use it' });
    expect(within(use).getByText('Una sola acción principal por pantalla')).toBeInTheDocument();
    const avoid = screen.getByRole('region', { name: 'When not to' });
    expect(within(avoid).getByText('Para ir a otra página')).toBeInTheDocument();
    expect(screen.getByText('get_ui_element("boton")')).toBeInTheDocument();
  });

  it('shows each token with its colors, and never paints what is not a color', async () => {
    renderWithProviders(<UiElementAside element={BUTTON} />);
    const tokens = await screen.findByRole('region', { name: 'Tokens' });
    const colors = within(tokens)
      .getAllByRole('listitem')
      .map((li) => [...li.querySelectorAll('i')].map((i) => i.style.background));
    expect(colors[0]).toEqual(['rgb(198, 244, 50)']); // the same by day and by night: once
    expect(colors[1]).toHaveLength(2);
    expect(colors[2]).toEqual([]);
    expect(within(tokens).getByText('#E5E9F0 · #272C34')).toBeInTheDocument();
  });

  it('leaves out the sections the element does not have', async () => {
    renderWithProviders(<UiElementAside element={{ ...BUTTON, use: [], avoid: [], tokens: [] }} />);
    await screen.findByText('For your agents');
    expect(screen.queryByRole('region', { name: 'When to use it' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Tokens' })).toBeNull();
  });
});
