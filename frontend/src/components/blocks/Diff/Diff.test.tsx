import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { Diff } from '.';

describe('Diff', () => {
  it('marks what was removed and added under the two sides', async () => {
    renderWithProviders(
      <Diff
        before={'Due Friday\nOwner Rayo'}
        after={'Due Friday\nOwner Mónica'}
        labels={['v1', 'v2']}
      />,
    );
    const diff = await screen.findByLabelText('Changes');
    expect(screen.getByText('− v1')).toBeInTheDocument();
    expect(screen.getByText('+ v2')).toBeInTheDocument();
    expect(diff).toHaveTextContent('Due Friday−Owner Rayo+Owner Mónica');
  });
});
