import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  ME,
  makeClient,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import { PasswordCard } from '.';

const MAC_OWNER = { ...ME, handle: 'monica', email: null, has_password: false, desktop: true };

async function typeNewPassword(value: string) {
  fireEvent.change(await screen.findByLabelText(/New password/), { target: { value } });
}

describe('PasswordCard', () => {
  it('lets someone without a password set one without a current one', async () => {
    const calls = mockFetch({
      'PATCH /api/v1/me': { status: 200, body: { ...MAC_OWNER, has_password: true } },
    });
    renderWithProviders(<PasswordCard />, makeClient(MAC_OWNER));
    // The Mac owner has no email, so the hint only names the handle.
    expect(
      await screen.findByText('Optional. Use it to sign in from a browser as @monica.'),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/Current password/)).not.toBeInTheDocument();
    await typeNewPassword('huerto-2026');
    fireEvent.click(screen.getByRole('button', { name: 'Set a password' }));
    await waitFor(() =>
      expect(calls).toContainEqual({
        method: 'PATCH',
        path: '/api/v1/me',
        body: { new_password: 'huerto-2026' },
      }),
    );
    expect(await screen.findByText('Password set')).toBeInTheDocument();
  });

  it('never asks the Mac app for the current one, so a forgotten password is no lock', async () => {
    renderWithProviders(<PasswordCard />, makeClient({ ...MAC_OWNER, has_password: true }));
    expect(await screen.findByText(/if you forgot it, type a new one/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Current password/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Change password' })).toBeInTheDocument();
  });

  it('asks a server user for the current password and says why it failed', async () => {
    const calls = mockFetch({
      'PATCH /api/v1/me': {
        status: 422,
        body: { status: 422, detail: 'Current password is incorrect.', errors: [] },
      },
    });
    renderWithProviders(<PasswordCard />);
    fireEvent.change(await screen.findByLabelText(/Current password/), {
      target: { value: 'old-one-1' },
    });
    await typeNewPassword('new-one-22');
    fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
    await waitFor(() =>
      expect(calls).toContainEqual({
        method: 'PATCH',
        path: '/api/v1/me',
        body: { current_password: 'old-one-1', new_password: 'new-one-22' },
      }),
    );
    expect(await screen.findByText(/Current password is incorrect/)).toBeInTheDocument();
  });
});
