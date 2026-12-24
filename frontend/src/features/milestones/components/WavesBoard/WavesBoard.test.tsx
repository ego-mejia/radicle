import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { wavesView } from '../../../../services/api/milestoneWaves';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { PLAN } from '../../fixtures';
import { WavesBoard } from '.';

async function move(key: string, to: string, status = 200, body: unknown = {}) {
  const calls = mockFetch({ [`PATCH /api/v1/tickets/${key}`]: { status, body } });
  renderWithProviders(<WavesBoard plan={PLAN} block={wavesView(PLAN).waves!} canMove />);
  await userEvent.click(await screen.findByRole('button', { name: `Move ${key} to another wave` }));
  fireEvent.click(await screen.findByRole('menuitem', { name: to }));
  await waitFor(() => expect(calls).toHaveLength(1));
  return calls[0]!.body;
}

describe('WavesBoard', () => {
  it('moves a ticket to another wave from its menu', async () => {
    const sent = await move('PA-1', 'Move to a new wave (3)');
    expect(sent).toEqual({ wave: 3, expected_version: 3 });
    expect(await screen.findByText('PA-1 is now in wave 3.')).toBeInTheDocument();
  });

  it('sends a moved ticket back to where its links say', async () => {
    const sent = await move('PA-2', 'Follow its links again');
    expect(sent).toEqual({ wave: null, expected_version: 3 });
  });

  it('says why a move failed', async () => {
    await move('PA-1', 'Move to wave 2', 409, { status: 409, detail: 'Reload it.', errors: [] });
    expect(await screen.findByText('Reload it.')).toBeInTheDocument();
  });

  it('keeps a wave a move left empty, so the numbers do not jump', async () => {
    const [first, second] = PLAN.waves;
    const plan = { ...PLAN, waves: [first!, { ...second!, wave: 3 }] };
    renderWithProviders(<WavesBoard plan={plan} block={wavesView(PLAN).waves!} canMove />);
    expect(await screen.findByText('Wave 2, empty')).toBeInTheDocument();
    expect(screen.getByText('Drop here for wave 4')).toBeInTheDocument();
  });

  it('only reads without permission to edit', async () => {
    renderWithProviders(<WavesBoard plan={PLAN} block={wavesView(PLAN).waves!} canMove={false} />);
    const second = within(await screen.findByRole('list', { name: 'Wave 2' }));
    expect(second.getByText('Moved by hand')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /another wave/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Drop here/)).not.toBeInTheDocument();
  });
});
