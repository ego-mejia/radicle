import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeClient, mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { CHANGED, DRAFT, NO_PLAN, PAGE, VALIDATED } from './fixtures';
import { MilestonePlan } from '.';

vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<typeof import('@tanstack/react-router')>()),
  useNavigate: () => navigate,
}));
const navigate = vi.fn(() => Promise.resolve());
const URL = '/api/v1/folio/plans/PA/V1';
const PATH = `/folio/p/${PAGE.id}-${PAGE.slug}`;

const show = () => renderWithProviders(<MilestonePlan project="PA" milestone="V1" />, makeClient());

describe('MilestonePlan', () => {
  beforeEach(() => navigate.mockClear());

  it('starts one with its headings and opens it to write', async () => {
    const calls = mockFetch({
      [`GET ${URL}`]: { status: 200, body: NO_PLAN },
      [`PUT ${URL}`]: { status: 200, body: DRAFT },
    });
    const user = userEvent.setup();
    show();
    expect(await screen.findByText('V1 has no plan yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Write it myself' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith({ to: `${PATH}/edit` }));
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ language: 'en', send: false });
  });

  it('turns what you want into a prompt for your Claude', async () => {
    mockFetch({ [`GET ${URL}`]: { status: 200, body: NO_PLAN } });
    const user = userEvent.setup();
    show();
    await user.type(
      await screen.findByRole('textbox', { name: 'Ask your Claude for the plan' }),
      'No lost emails',
    );
    await user.click(screen.getByRole('button', { name: 'Copy prompt' }));
    const copied = await navigator.clipboard.readText();
    expect(copied).toContain('the milestone V1, of the project PA');
    expect(copied).toContain('What I want: No lost emails');
  });

  it('uses a page that already exists, found by its link', async () => {
    const calls = mockFetch({
      [`GET ${URL}`]: { status: 200, body: NO_PLAN },
      [`GET /api/v1/folio/nodes/${PAGE.id}`]: { status: 200, body: { ...PAGE, space: 'eng' } },
      [`PUT ${URL}/page`]: { status: 200, body: VALIDATED },
    });
    const user = userEvent.setup();
    show();
    await user.click(await screen.findByRole('button', { name: 'Use a page that already exists' }));
    await user.click(screen.getByRole('searchbox', { name: 'Find the page' }));
    await user.paste(`https://radicle.example${PATH}`);
    await user.click(await screen.findByRole('button', { name: /Plan of V1/ }));
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ node_id: PAGE.id }),
    );
  });

  it('is a draft until a person validates it, and then it can be copied', async () => {
    mockFetch({
      [`GET ${URL}`]: { status: 200, body: DRAFT },
      [`POST ${URL}/validate`]: { status: 200, body: VALIDATED },
      [`GET ${URL}/prompt`]: { status: 200, body: { prompt: 'Carry out the plan of V1' } },
    });
    const user = userEvent.setup();
    show();
    expect(await screen.findByText('Draft')).toBeInTheDocument();
    expect(screen.getByText('No lost emails')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy as a prompt' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Validate' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(/It becomes version 1/)).toBeInTheDocument();
    mockFetch({
      [`GET ${URL}`]: { status: 200, body: VALIDATED },
      [`POST ${URL}/validate`]: { status: 200, body: VALIDATED },
      [`GET ${URL}/prompt`]: { status: 200, body: { prompt: 'Carry out the plan of V1' } },
    });
    await user.click(dialog.getByRole('button', { name: 'Validate' }));
    await user.click(await screen.findByRole('button', { name: 'Copy as a prompt' }));
    expect(await screen.findByLabelText('The prompt')).toHaveTextContent('Carry out the plan');
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await navigator.clipboard.readText()).toBe('Carry out the plan of V1');
  });

  it('shows what changed since, over the version that counts', async () => {
    mockFetch({ [`GET ${URL}`]: { status: 200, body: CHANGED } });
    const user = userEvent.setup();
    show();
    expect(await screen.findByText('Changes not validated')).toBeInTheDocument();
    expect(screen.getByText('With retries')).toBeInTheDocument();
    expect(screen.getByText('It lost some')).toBeInTheDocument();
    // What stays is folded, except the heading of what changes.
    expect(screen.getByText('1 part unchanged')).toBeInTheDocument();
    expect(screen.getByText('Why')).not.toBeVisible();
    expect(screen.getByRole('heading', { name: 'Decisions' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Version 1, the one that counts' }));
    expect(screen.queryByText('With retries')).toBeNull();
    expect(screen.getByText('No lost emails')).toBeInTheDocument();
    expect(screen.getByText('History: 1 version')).toBeInTheDocument();
    expect(screen.getByText('First version')).toBeInTheDocument();
  });

  it('removes the plan and leaves its page', async () => {
    const calls = mockFetch({
      [`GET ${URL}`]: { status: 200, body: VALIDATED },
      [`DELETE ${URL}/page`]: { status: 204, body: undefined },
    });
    const user = userEvent.setup();
    show();
    await user.click(await screen.findByRole('button', { name: 'More options of the plan' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Remove the plan' }));
    await user.click(await screen.findByRole('button', { name: 'Remove the plan' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
  });

  it.each([
    [{ can_write: false }, 'Whoever edits the tickets of PA can write it.'],
    [{ state: 'hidden', can_write: false }, /a draft nobody published/],
  ])('says why there is nothing to read: %o', async (more, text) => {
    mockFetch({ [`GET ${URL}`]: { status: 200, body: { ...NO_PLAN, ...more } } });
    show();
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Write it myself' })).toBeNull();
  });
});
