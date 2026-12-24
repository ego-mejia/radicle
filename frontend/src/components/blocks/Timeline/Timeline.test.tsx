import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { Timeline } from '.';

describe('Timeline', () => {
  it('lays milestones out in order with their date and status', async () => {
    renderWithProviders(
      <Timeline
        items={[{ date: 'Dec 12', title: 'Kit', status: 'in_progress' }, { title: 'GA' }]}
      />,
    );
    const [kit, ga] = within(await screen.findByRole('list', { name: 'Timeline' })).getAllByRole(
      'listitem',
    );
    expect(kit).toHaveTextContent('Dec 12KitIn progress');
    expect(ga).toHaveTextContent('GA');
  });
});
