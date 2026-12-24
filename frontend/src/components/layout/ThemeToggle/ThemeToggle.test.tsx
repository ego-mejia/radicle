import { act, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../test/renderWithProviders';
import { ThemeToggle } from '.';

const SAVED = { theme: 'dark', language: 'en', density: 'comfortable', shortcuts: true };

describe('ThemeToggle', () => {
  beforeEach(() => localStorage.setItem('radicle.theme', 'dark'));

  it('goes back to day and saves it', async () => {
    const calls = mockFetch({
      'PATCH /api/v1/me/preferences': (_req, body) => ({
        status: 200,
        body: { ...SAVED, ...(body as object) },
      }),
    });
    renderWithProviders(<ThemeToggle />);
    const toDay = await screen.findByRole('button', { name: 'Light mode' });
    await act(async () => toDay.click());

    expect(await screen.findByRole('button', { name: 'Dark mode' })).toBeInTheDocument();
    expect(localStorage.getItem('radicle.theme')).toBe('light');
    await waitFor(() =>
      expect(calls).toContainEqual({
        method: 'PATCH',
        path: '/api/v1/me/preferences',
        body: { theme: 'light' },
      }),
    );
  });

  it('starts in the day after reopening the app on day', async () => {
    localStorage.setItem('radicle.theme', 'light');
    mockFetch({});
    renderWithProviders(<ThemeToggle />);
    expect(await screen.findByRole('button', { name: 'Dark mode' })).toBeInTheDocument();
  });
});
