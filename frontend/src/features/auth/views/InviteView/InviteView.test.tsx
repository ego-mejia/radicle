import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ME, mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { InviteView } from '.';

const navigate = vi.fn();
vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<typeof import('@tanstack/react-router')>()),
  useParams: () => ({ token: 'abc' }),
  useNavigate: () => navigate,
  Link: ({ children }: { children: React.ReactNode }) => <a href="/login">{children}</a>,
}));
const LINK = '/api/v1/invites/abc';

describe('InviteView', () => {
  it('makes the password and enters', async () => {
    const calls = mockFetch({
      [`GET ${LINK}`]: {
        status: 200,
        body: { handle: 'monica', display_name: 'Mónica', expires_at: '2026-12-31T10:00:00Z' },
      },
      [`POST ${LINK}`]: { status: 200, body: ME },
    });
    renderWithProviders(<InviteView />);
    expect(await screen.findByRole('heading', { name: 'Hi, Mónica' })).toBeVisible();
    expect(screen.getByLabelText('Your user')).toHaveValue('monica');
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'huerto-2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Make password and enter' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: '/' }));
    expect(calls.at(-1)?.body).toEqual({ password: 'huerto-2026' });
  });

  it.each([
    [410, /It expired/],
    [404, /already used/],
  ])('says why a link no longer works (%i)', async (status, text) => {
    mockFetch({ [`GET ${LINK}`]: { status, body: { detail: 'x', status, errors: [] } } });
    renderWithProviders(<InviteView />);
    expect(await screen.findByText(text)).toBeVisible();
    expect(screen.getByText('Go to sign in')).toBeVisible();
  });
});
