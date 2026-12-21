import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ME, makeClient, renderWithProviders } from '../../../../../test/renderWithProviders';
import { ProfileMenu } from '.';

async function openMenu() {
  await userEvent.click(await screen.findByRole('button', { name: 'Profile' }));
  await screen.findByRole('menuitem', { name: 'Profile' });
}

describe('ProfileMenu', () => {
  it('offers to sign out on a server', async () => {
    renderWithProviders(<ProfileMenu />);
    await openMenu();
    expect(screen.getByRole('menuitem', { name: 'Sign out' })).toBeInTheDocument();
  });

  it('has no sign out in the Mac app, where the owner enters without a password', async () => {
    renderWithProviders(<ProfileMenu />, makeClient({ ...ME, desktop: true }));
    await openMenu();
    expect(screen.queryByRole('menuitem', { name: 'Sign out' })).not.toBeInTheDocument();
  });
});
