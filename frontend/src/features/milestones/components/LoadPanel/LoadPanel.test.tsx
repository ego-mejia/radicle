import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { wavesView } from '../../../../services/api/milestoneWaves';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import { PLAN } from '../../fixtures';
import { LoadPanel } from '.';

describe('LoadPanel', () => {
  it('shows bars, and the same tickets as a table', async () => {
    renderWithProviders(<LoadPanel plan={PLAN} blocks={wavesView(PLAN).load} />);
    expect(await screen.findByRole('list', { name: 'Ranking' })).toHaveTextContent('20 min');
    fireEvent.click(screen.getByRole('button', { name: 'See as a table' }));
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows).toHaveLength(4);
    expect(rows[1]).toHaveTextContent('PA-1TaskExport the data20458');
    expect(screen.queryByRole('list', { name: 'Ranking' })).not.toBeInTheDocument();
  });
});
