import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  makeClient,
  ME,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import { LocalNetworkCard } from '.';

const NETWORK = '/api/v1/desktop/network';
const url = 'http://192.168.1.20:47800';
const setup = (network: { status: number; body: unknown }, desktop = true) => {
  const calls = mockFetch({
    [`GET ${NETWORK}`]: network,
    [`PUT ${NETWORK}`]: (_, body) => ({ status: 200, body: { ...(body as object), url } }),
  });
  renderWithProviders(<LocalNetworkCard />, makeClient({ ...ME, desktop }));
  return calls;
};

describe('LocalNetworkCard', () => {
  it('opens after the warning, says where, and closes at once', async () => {
    const calls = setup({ status: 200, body: { enabled: false, url } });
    const changes = () => calls.filter((c) => c.method === 'PUT').map((c) => c.body);
    fireEvent.click(await screen.findByRole('switch'));
    expect(await screen.findByText(/The connection is not encrypted/)).toBeVisible();
    expect(changes()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Turn on' }));
    expect(await screen.findByRole('note')).toHaveTextContent(`${url}. Turn it off`);

    fireEvent.click(screen.getByRole('switch'));
    await waitFor(() => expect(screen.queryByRole('note')).not.toBeInTheDocument());
    expect(changes()).toEqual([{ enabled: true }, { enabled: false }]);
  });

  it('only lets the owner change it, on the Mac', async () => {
    setup({ status: 200, body: { enabled: true, url } }, false);
    expect(await screen.findByRole('switch')).toBeDisabled();
    expect(screen.getByText(/It changes in the app/)).toBeVisible();
    expect(screen.getByRole('note')).toHaveTextContent(url);
  });

  it('is not on a server', async () => {
    const calls = setup({ status: 404, body: { detail: 'x', status: 404, errors: [] } }, false);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(screen.queryByText('Local network')).not.toBeInTheDocument();
  });
});
