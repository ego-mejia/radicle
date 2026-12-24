import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { ChartBlock } from '.';
import { seriesData } from './series';

describe('ChartBlock', () => {
  it('turns the kit series into a table, one column per series', () => {
    const series = [
      { name: 'Mónica', values: [2, 3] },
      { name: 'Rayo', values: [1] },
    ];
    expect(seriesData(['Mon', 'Tue'], series)).toEqual([
      ['', 'Mónica', 'Rayo'],
      ['Mon', 2, 1],
      ['Tue', 3, 0],
    ]);
  });

  it('draws the bars and reads them as a table', async () => {
    const data = seriesData(['Mon'], [{ name: 'Closed', values: [5] }]);
    renderWithProviders(<ChartBlock kind="bar" title="This week" data={data} stacked goal={4} />);
    expect(await screen.findByRole('img', { name: 'This week' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show table' }));
    expect(within(screen.getByRole('table')).getAllByRole('row')[1]).toHaveTextContent('Mon5');
  });

  it('says so when there is nothing to draw', async () => {
    renderWithProviders(<ChartBlock kind="line" data={null} />);
    expect(await screen.findByText('There is nothing to draw yet.')).toBeInTheDocument();
  });
});
