import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TICKET } from '../../../../test/fixtures';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { PART, REPO, SAID } from '../../test/fixtures';
import { BranchTools } from '.';

const B = '/api/v1/projects/PA/branches';
const OK = { status: 200, body: {} };
const problem = (code: string) => ({
  type: `https://radicle.dev/problems/${code}`,
  title: 'Conflict',
  status: 409,
  detail: 'As the API says it',
  errors: [],
});
const props = { project: 'PA', repo: REPO, part: PART, ticket: 'PA-4', canEdit: true };

describe('BranchTools', () => {
  it('asks before it brings what is new in the base, and says if it conflicts', async () => {
    let status = 409;
    const calls = mockFetch({
      [`POST ${B}/update`]: () =>
        status === 409 ? { status, body: problem('github_conflict') } : OK,
    });
    renderWithProviders(<BranchTools {...props} />);
    expect(await screen.findByText('Draw the button')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Update from its base' }));
    const ask = await screen.findByRole('dialog', { name: 'Bring what is new in feat/v1-wave-1' });
    expect(ask).toHaveTextContent('the 3 new commits of feat/v1-wave-1');
    expect(calls).toEqual([]);
    fireEvent.click(within(ask).getByRole('button', { name: 'Yes, update' }));
    expect(await screen.findByText(/the changes conflict/)).toBeInTheDocument();
    status = 200;
    fireEvent.click(within(ask).getByRole('button', { name: 'Yes, update' }));
    expect(
      await screen.findByText('feat/pa-4-wallet is up to date with feat/v1-wave-1'),
    ).toBeInTheDocument();
    expect(calls.at(-1)?.body).toEqual({ repo: 'shop', branch: 'feat/pa-4-wallet' });
  });

  it('opens its pull request with a text that can be changed', async () => {
    const calls = mockFetch({
      [`POST ${B}/pull`]: (_, body) =>
        (body as { title: string }).title === 'The wallet'
          ? OK
          : { status: 403, body: problem('github_read_only') },
    });
    renderWithProviders(<BranchTools {...props} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open pull request' }));
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Pull request into feat/v1-wave-1' }),
    );
    expect(dialog.getByRole('note')).toHaveTextContent('monica/shop is public');
    const title = dialog.getByLabelText('Title');
    expect(title).toHaveValue('Pay with the wallet (PA-4)');
    fireEvent.click(dialog.getByRole('button', { name: 'Open pull request' }));
    expect(await dialog.findByText(/The connected token only reads/)).toBeInTheDocument();
    fireEvent.change(title, { target: { value: 'The wallet' } });
    fireEvent.click(dialog.getByRole('switch'));
    fireEvent.click(dialog.getByRole('button', { name: 'Open pull request' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls.at(-1)?.body).toEqual({
      repo: 'shop',
      branch: 'feat/pa-4-wallet',
      title: 'The wallet',
      body: '- Draw the button',
      draft: true,
    });
  });

  it('changes its ticket and its stage', async () => {
    const calls = mockFetch({
      [`PATCH ${B}`]: OK,
      'GET /api/v1/tickets': { status: 200, body: { items: [TICKET], next_cursor: null } },
    });
    renderWithProviders(<BranchTools {...props} ticket={null} />);
    fireEvent.change(await screen.findByLabelText('Stage'), { target: { value: 'tests' } });
    expect(await screen.findByText('Saved')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Link to a ticket' }));
    fireEvent.click(await screen.findByRole('button', { name: /API de pagos/ }));
    expect(await screen.findByText('Linked to PA-4')).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'PATCH').map((c) => c.body)).toEqual([
      { repo: 'shop', branch: 'feat/pa-4-wallet', stage: 'tests' },
      { repo: 'shop', branch: 'feat/pa-4-wallet', ticket: 'PA-4' },
    ]);
  });

  it('says who told it when it is not on GitHub, and stops showing it', async () => {
    const calls = mockFetch({ [`DELETE ${B}`]: OK });
    renderWithProviders(<BranchTools {...props} part={SAID} />);
    expect(await screen.findByText(/Claude told how it goes/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Update from its base' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open pull request' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(await screen.findByText("It doesn't show any more")).toBeInTheDocument();
    expect(calls[0]?.path).toBe(`${B}?repo=shop&branch=fix%2Fcoupon`);
  });

  it('only shows how it goes to who can not edit', async () => {
    const pull = { number: 91, url: 'https://github.com/monica/shop/pull/91' };
    const part = { ...PART, conflicts: true, pull: { ...pull, title: 'Wallet', state: 'open' } };
    renderWithProviders(<BranchTools {...props} part={part as typeof PART} canEdit={false} />);
    expect(await screen.findByText('It conflicts with feat/v1-wave-1.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PR #91' })).toHaveAttribute('href', pull.url);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
