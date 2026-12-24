import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { BlockCatalog } from '.';
import type { KitEntry } from '../types';

const entry = (id: KitEntry['id'], group: KitEntry['group'], example: KitEntry['example']) => ({
  id,
  group,
  description: id,
  schema: { properties: {} },
  example,
});
const items: KitEntry[] = [
  entry('tiles', 'numbers', { type: 'tiles', items: [{ label: 'Closed', value: 7 }] }),
  entry('note', 'actions', { type: 'note', text: 'Three tickets are late.' }),
];

describe('BlockCatalog', () => {
  it('filters the blocks by group and opens one', async () => {
    renderWithProviders(<BlockCatalog items={items} groups={['numbers', 'actions']} />);
    const grid = await screen.findByRole('list', { name: 'Blocks' });
    expect(within(grid).getAllByRole('listitem')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
    expect(within(grid).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Actions' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(grid).getByRole('button', { name: /Note/ }));
    expect(screen.getByRole('region', { name: 'Note' })).toHaveTextContent('Three tickets');
    fireEvent.click(within(grid).getByRole('button', { name: /Note/ }));
    expect(screen.getByText('Pick a block to see its fields and its example.')).toBeInTheDocument();
  });
});
