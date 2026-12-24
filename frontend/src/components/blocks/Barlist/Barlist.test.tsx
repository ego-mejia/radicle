import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { Barlist } from '.';

describe('Barlist', () => {
  it('ranks the items from largest to smallest with their unit', async () => {
    const items = [
      { label: 'Rayo', value: 4 },
      { label: 'Mónica', value: 9, note: 'two reopened' },
    ];
    renderWithProviders(<Barlist items={items} unit="closed" />);
    const rows = within(await screen.findByRole('list', { name: 'Ranking' })).getAllByRole(
      'listitem',
    );
    expect(rows.map((r) => r.textContent)).toEqual(['Mónica9 closedtwo reopened', 'Rayo4 closed']);
  });

  it('draws a line up to the most each one could reach', async () => {
    const items = [
      { label: 'WEB-1', value: 20, most: 80 },
      { label: 'WEB-2', value: 10 },
    ];
    renderWithProviders(<Barlist items={items} unit="min" />);
    const rows = within(await screen.findByRole('list', { name: 'Ranking' })).getAllByRole(
      'listitem',
    );
    expect(rows[0]).toHaveTextContent('20 min up to 80');
    const widths = (row?: HTMLElement) =>
      [...row!.querySelectorAll<HTMLElement>('[style]')].map((el) => el.style.width);
    expect(widths(rows[0])).toEqual(['100%', '25%']);
    expect(widths(rows[1])).toEqual(['12.5%']);
  });
});
