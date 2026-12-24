import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { CONNECTION, REPO } from '../../test/fixtures';
import { ConnectionBar } from '.';

const URL = '/api/v1/projects/PA/repos/shop/github';
const at = { project: 'PA', host: 'github.com' };

describe('ConnectionBar', () => {
  it('reads now, and disconnects after saying what is deleted', async () => {
    const calls = mockFetch({
      [`POST ${URL}/sync`]: { status: 200, body: CONNECTION },
      [`DELETE ${URL}`]: { status: 204, body: undefined },
    });
    renderWithProviders(<ConnectionBar {...at} repo={REPO} canSync canManage />);
    expect(await screen.findByText('Connected')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'monica/shop' })).toHaveAttribute(
      'href',
      'https://github.com/monica/shop',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Read now' }));
    await waitFor(() => expect(calls[0]?.path).toBe(`${URL}/sync`));
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    expect(await screen.findByText(/Radicle deletes the token/)).toBeInTheDocument();
    expect(calls).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
  });

  it('says what went wrong and whether it goes on trying', async () => {
    const failing = (problem: string) => ({ ...REPO, connection: { ...CONNECTION, problem } });
    const first = renderWithProviders(
      <ConnectionBar {...at} repo={failing('github_token')} canSync={false} canManage={false} />,
    );
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('GitHub no longer accepts the token');
    expect(alert).not.toHaveTextContent('tries again');
    expect(screen.queryByRole('button')).toBeNull();
    first.unmount();
    renderWithProviders(
      <ConnectionBar {...at} repo={failing('github_limited')} canSync canManage={false} />,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('tries again every two minutes');
  });

  it('warns about a token that opens every repo', async () => {
    const broad = { ...REPO, connection: { ...CONNECTION, broad: true } };
    renderWithProviders(<ConnectionBar {...at} repo={broad} canSync canManage />);
    expect(await screen.findByRole('note')).toHaveTextContent('opens every repo of monica');
    fireEvent.click(screen.getByRole('button', { name: 'Change token' }));
    expect(await screen.findByLabelText('Token')).toBeInTheDocument();
  });
});
