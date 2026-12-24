import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { Tiles } from '.';

describe('Tiles', () => {
  it('shows each figure with its change and hint', async () => {
    renderWithProviders(
      <Tiles
        items={[
          { label: 'Closed', value: 30, delta: '+7 vs last week', tone: 'good' },
          { label: 'On time', value: '90 %', hint: 'goal 85 %' },
        ]}
      />,
    );
    const [closed, onTime] = within(
      await screen.findByRole('list', { name: 'Figures' }),
    ).getAllByRole('listitem');
    expect(closed).toHaveTextContent('Closed30+7 vs last week');
    expect(onTime).toHaveTextContent('On time90 %goal 85 %');
  });
});
