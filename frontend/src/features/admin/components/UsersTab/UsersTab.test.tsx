import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  makeClient,
  ME,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import { UsersTab } from '.';

const NETWORK = '/api/v1/desktop/network';
const invite = { url: 'http://127.0.0.1:47800/invite/abc', expires_at: '2026-12-31T10:00:00Z' };
const person = (handle: string, more = {}) => ({
  ...ME,
  handle,
  display_name: handle,
  invite_expires_at: null,
  ...more,
});
const setup = (network: { status: number; body: unknown }, desktop = true) => {
  const calls = mockFetch({
    'GET /api/v1/users': {
      status: 200,
      body: { items: [person(ME.handle), person('ana')], next_cursor: null },
    },
    'POST /api/v1/users': {
      status: 201,
      body: { ...person('monica', { display_name: 'Mónica' }), invite },
    },
    'POST /api/v1/users/ana/invite': { status: 201, body: invite },
    [`GET ${NETWORK}`]: network,
    [`PUT ${NETWORK}`]: {
      status: 200,
      body: { enabled: true, url: 'http://192.168.1.20:47800' },
    },
  });
  renderWithProviders(<UsersTab />, makeClient({ ...ME, desktop }));
  return calls;
};
const closed = { status: 200, body: { enabled: false, url: 'http://192.168.1.20:47800' } };
const writeText = vi.fn().mockResolvedValue(undefined);

describe('UsersTab', () => {
  beforeEach(() => {
    writeText.mockClear();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  });

  it('creates an account, opens the network after a warning and copies what to send', async () => {
    const calls = setup(closed);
    fireEvent.click(await screen.findByRole('button', { name: 'New account' }));
    const fill = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fill('Name', 'Mónica');
    fill('Handle', 'monica');
    fill('Email', 'monica@example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    const ready = await screen.findByRole('dialog', { name: "Mónica's account" });
    expect(calls.find((c) => c.path === '/api/v1/users' && c.method === 'POST')?.body).toEqual({
      handle: 'monica',
      display_name: 'Mónica',
      email: 'monica@example.com',
    });
    expect(ready).toHaveTextContent('http://127.0.0.1:47800/invite/abc');
    expect(ready).toHaveTextContent('only opens on this Mac');

    fireEvent.click(await within(ready).findByRole('switch'));
    expect(await screen.findByText(/The connection is not encrypted/)).toBeVisible();
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Turn on' }));
    await waitFor(() => expect(ready).toHaveTextContent('http://192.168.1.20:47800/invite/abc'));

    fireEvent.click(within(ready).getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const text = writeText.mock.calls[0]?.[0] as string;
    expect(text).toContain('Open http://192.168.1.20:47800/invite/abc\nYour user: monica');
  });

  it('makes another link for someone who cannot enter', async () => {
    setup({ status: 404, body: { detail: 'x', status: 404, errors: [] } }, false);
    fireEvent.click(await screen.findByRole('button', { name: 'New link' }));
    expect(await screen.findByRole('dialog', { name: "ana's account" })).toBeVisible();
    // A server has no network to open.
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });
});
