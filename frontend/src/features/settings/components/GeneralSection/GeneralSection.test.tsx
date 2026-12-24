import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PROJECT } from '../../../../test/fixtures';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { GeneralSection } from '.';

describe('GeneralSection', () => {
  it('saves the color of the project with the rest', async () => {
    let sent: unknown;
    mockFetch({
      'PATCH /api/v1/projects/PA': (_: unknown, body: unknown) => {
        sent = body;
        return { status: 200, body: { ...PROJECT, color: 'violet' } };
      },
    });
    renderWithProviders(<GeneralSection project={PROJECT} isAdmin />);
    expect(await screen.findByRole('radio', { name: 'Lime' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'Violet' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent).toMatchObject({ name: 'ProyectoA', color: 'violet' }));
  });

  it('shows the color to who cannot change it', async () => {
    mockFetch({});
    renderWithProviders(<GeneralSection project={PROJECT} isAdmin={false} />);
    expect(await screen.findByRole('radio', { name: 'Violet' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
  });
});
