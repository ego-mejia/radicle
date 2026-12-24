import { act, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../test/renderWithProviders';
import { useApplyPreferences } from './useApplyPreferences';
import { useSetTheme } from './useSetTheme';
import { useThemeMode } from './useThemeMode';

const SAVED = { theme: 'light', language: 'en', density: 'comfortable', shortcuts: true };

/** The app shell, which applies the saved preferences when it mounts. */
function Shell() {
  useApplyPreferences();
  return <span data-testid="shell">shell</span>;
}

/** A theme toggle outside the shell (like the sidebar in Docs) and a way to leave and come back. */
function Probe() {
  const { mode } = useThemeMode();
  const setTheme = useSetTheme();
  const [inShell, setInShell] = useState(true);
  return (
    <div>
      <span data-testid="mode">{mode}</span>
      <button onClick={() => setTheme('dark')}>dark</button>
      <button onClick={() => setInShell((v) => !v)}>switch</button>
      {inShell && <Shell />}
    </div>
  );
}

describe('the theme you pick', () => {
  beforeEach(() => localStorage.clear());

  it('stays when the app shell mounts again', async () => {
    let saved = { ...SAVED };
    const calls = mockFetch({
      'GET /api/v1/me/preferences': () => ({ status: 200, body: saved }),
      'PATCH /api/v1/me/preferences': (_req, body) => {
        saved = { ...saved, ...(body as object) };
        return { status: 200, body: saved };
      },
    });
    renderWithProviders(<Probe />);
    await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('light'));

    await act(async () => screen.getByRole('button', { name: 'switch' }).click()); // to Docs
    await act(async () => screen.getByRole('button', { name: 'dark' }).click());
    await act(async () => screen.getByRole('button', { name: 'switch' }).click()); // to Tickets

    expect(screen.getByTestId('shell')).toBeInTheDocument();
    expect(screen.getByTestId('mode')).toHaveTextContent('dark');
    await waitFor(() =>
      expect(calls).toContainEqual({
        method: 'PATCH',
        path: '/api/v1/me/preferences',
        body: { theme: 'dark' },
      }),
    );
    expect(screen.getByTestId('mode')).toHaveTextContent('dark');
  });

  it('reverts to the saved theme when saving fails', async () => {
    mockFetch({
      'GET /api/v1/me/preferences': { status: 200, body: SAVED },
      'PATCH /api/v1/me/preferences': { status: 500, body: { status: 500, detail: 'down' } },
    });
    renderWithProviders(<Probe />);
    await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('light'));
    await act(async () => screen.getByRole('button', { name: 'dark' }).click());
    await waitFor(() => expect(screen.getByTestId('mode')).toHaveTextContent('light'));
  });

  it('is not undone by saved preferences that arrive after it', async () => {
    let answerLoad: (r: Response) => void = () => {};
    globalThis.fetch = (async (input: Request) => {
      if (input.method === 'GET') return new Promise<Response>((resolve) => (answerLoad = resolve));
      const body = JSON.parse(await input.text()) as object;
      return new Response(JSON.stringify({ ...SAVED, ...body }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;
    renderWithProviders(<Probe />);
    // The click lands while the saved preferences (day) are still loading.
    const dark = await screen.findByRole('button', { name: 'dark' });
    await act(async () => dark.click());
    await act(async () =>
      answerLoad(
        new Response(JSON.stringify(SAVED), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    await act(async () => screen.getByRole('button', { name: 'switch' }).click());
    await act(async () => screen.getByRole('button', { name: 'switch' }).click());
    expect(screen.getByTestId('mode')).toHaveTextContent('dark');
  });
});
