import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { CONNECTION, REPO } from '../../test/fixtures';
import { ConnectForm } from '.';

const URL = '/api/v1/projects/PA/repos/shop/github';
const TOKEN = `github_pat_${'a'.repeat(30)}`;
const problem = (code: string) => ({
  type: `https://radicle.dev/problems/${code}`,
  title: 'Conflict',
  status: 409,
  detail: 'As the API says it',
  errors: [],
});

async function send(token: string) {
  fireEvent.change(await screen.findByLabelText('Token'), { target: { value: token } });
  fireEvent.click(screen.getByRole('button', { name: 'Connect' }));
}

describe('ConnectForm', () => {
  it('says how to get the token and connects with it', async () => {
    const onDone = vi.fn();
    const calls = mockFetch({ [`PUT ${URL}`]: { status: 200, body: CONNECTION } });
    renderWithProviders(
      <ConnectForm project="PA" host="github.com" repos={[REPO]} onDone={onDone} />,
    );
    const create = await screen.findByRole('link', { name: 'Create the token on GitHub' });
    expect(create).toHaveAttribute('href', expect.stringContaining('target_name=monica'));
    expect(screen.getByText('Only select repositories')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Connect' })).toBeDisabled();
    await send(` ${TOKEN} `);
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(calls.find((c) => c.method === 'PUT')).toMatchObject({
      path: URL,
      body: { token: TOKEN },
    });
    // It doesn't stay in the page.
    expect(screen.getByLabelText('Token')).toHaveValue('');
  });

  it('asks for more permissions only when you want Radicle to write', async () => {
    renderWithProviders(<ConnectForm project="PA" host="github.com" repos={[REPO]} />);
    const create = await screen.findByRole('link', { name: 'Create the token on GitHub' });
    expect(create).toHaveAttribute('href', expect.stringContaining('contents=read'));
    expect(screen.getByText(/It can't change your code/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('switch', { name: /open pull requests/ }));
    expect(create).toHaveAttribute('href', expect.stringContaining('contents=write'));
    expect(screen.getByText(/always when someone asks and confirms/)).toBeInTheDocument();
  });

  it('stops what is not a token before sending it, and explains what GitHub said', async () => {
    const calls = mockFetch({ [`PUT ${URL}`]: { status: 409, body: problem('github_access') } });
    renderWithProviders(<ConnectForm project="PA" host="github.com" repos={[REPO]} />);
    await send('monica/shop');
    expect(await screen.findByText(/doesn't look like a GitHub token/)).toBeInTheDocument();
    expect(calls).toEqual([]);
    await send(TOKEN);
    expect(await screen.findByText(/The token can't read this repo/)).toBeInTheDocument();
  });

  it('chooses among several repos', async () => {
    const calls = mockFetch({});
    const other = { name: 'docs', full_name: 'monica/docs', connection: null };
    renderWithProviders(<ConnectForm project="PA" host="github.com" repos={[REPO, other]} />);
    fireEvent.change(await screen.findByLabelText('Repo'), { target: { value: 'docs' } });
    expect(screen.getByText('monica/docs', { selector: 'code' })).toBeInTheDocument();
    await send(TOKEN);
    await waitFor(() => expect(calls[0]?.path).toBe('/api/v1/projects/PA/repos/docs/github'));
  });
});
