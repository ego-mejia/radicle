import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { DataTable } from '.';

const columns = [
  { key: 'who', label: 'Who' },
  { key: 'closed', label: 'Closed', align: 'right' as const },
];
const rows = [
  { who: 'Rayo', closed: 4 },
  { who: 'Mónica', closed: 9 },
  { who: 'Lupa', closed: null },
];

describe('DataTable', () => {
  it('starts sorted by its column and sorts by any other', async () => {
    renderWithProviders(<DataTable columns={columns} rows={rows} sort="closed" />);
    const names = () =>
      within(screen.getByRole('table'))
        .getAllByRole('row')
        .slice(1)
        .map((r) => r.firstChild?.textContent);
    await screen.findByRole('table');
    expect(names()).toEqual(['Mónica', 'Rayo', 'Lupa']);
    fireEvent.click(screen.getByRole('button', { name: 'Sort by Closed' }));
    expect(names()).toEqual(['Rayo', 'Mónica', 'Lupa']);
    fireEvent.click(screen.getByRole('button', { name: 'Sort by Who' }));
    expect(names()).toEqual(['Rayo', 'Mónica', 'Lupa']);
    expect(screen.getByRole('columnheader', { name: /Who/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
  });
});
