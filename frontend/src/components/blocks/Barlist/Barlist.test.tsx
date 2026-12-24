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
});
