import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../services/api/client';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { LoadFailed } from '.';

const problem = (status: number) =>
  new ApiError({ type: 'about:blank', title: '', status, detail: '', errors: [] });

describe('LoadFailed', () => {
  it('says the thing does not exist only when the server said so', async () => {
    renderWithProviders(<LoadFailed error={problem(404)} notFound="Gone" onRetry={() => {}} />);
    expect(await screen.findByText('Gone')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('offers a retry when the server or its database is down', async () => {
    const onRetry = vi.fn();
    renderWithProviders(<LoadFailed error={problem(503)} notFound="Gone" onRetry={onRetry} />);
    expect(await screen.findByText('Radicle is not answering right now.')).toBeInTheDocument();
    expect(screen.queryByText('Gone')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('treats a failed connection like a server that is down', async () => {
    renderWithProviders(
      <LoadFailed error={new TypeError('Failed to fetch')} notFound="Gone" onRetry={() => {}} />,
    );
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
