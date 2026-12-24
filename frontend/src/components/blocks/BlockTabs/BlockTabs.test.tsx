import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { BlockTabs } from '.';

describe('BlockTabs', () => {
  it('shows one tab of blocks at a time', async () => {
    const tabs = [
      { label: 'Week', blocks: [{ type: 'note' as const, text: 'Seven closed' }] },
      { label: 'Month', blocks: [{ type: 'note' as const, text: 'Thirty closed' }] },
    ];
    renderWithProviders(
      <BlockTabs tabs={tabs} render={(b) => (b.type === 'note' ? b.text : b.type)} />,
    );
    expect(await screen.findByRole('tabpanel', { name: 'Week' })).toHaveTextContent('Seven');
    fireEvent.click(screen.getByRole('tab', { name: 'Month' }));
    expect(screen.getByRole('tabpanel', { name: 'Month' })).toHaveTextContent('Thirty closed');
  });
});
