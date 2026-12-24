import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../../../test/renderWithProviders';
import type { SearchModel } from '../../../../../../services/api/embeddings';
import { ModelRow } from '.';

const SMALL: SearchModel = {
  id: 'multilingual-e5-small',
  name: 'Multilingual E5 small',
  repo: 'intfloat/multilingual-e5-small',
  license: 'MIT',
  languages: 100,
  dims: 384,
  size_bytes: 487351240,
  default: true,
  state: 'available',
  downloaded_bytes: 0,
  error: null,
  active: false,
  downloaded_at: null,
  runner: 'radicle',
  command: null,
};
const URL = '/api/v1/admin/embeddings/multilingual-e5-small';
const OK = { status: 200, body: { models: [], active: null, embedded: null } };

function show(over: Partial<SearchModel> = {}, onTry = () => {}) {
  renderWithProviders(
    <table>
      <tbody>
        <ModelRow model={{ ...SMALL, ...over }} onTry={onTry} />
      </tbody>
    </table>,
  );
}

describe('ModelRow', () => {
  it('shows size, languages and license, and downloads the model', async () => {
    const calls = mockFetch({ [`POST ${URL}/download`]: { ...OK, status: 202 } });
    show();
    expect(await screen.findByText('intfloat/multilingual-e5-small')).toBeInTheDocument();
    expect(screen.getByText('487 MB')).toBeInTheDocument();
    expect(screen.getByText('100 languages')).toBeInTheDocument();
    expect(screen.getByText('Fast, good in Spanish')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Download' }));
    await waitFor(() => expect(calls.map((c) => c.path)).toContain(`${URL}/download`));
  });

  it('shows how far a download is, and why one failed', async () => {
    mockFetch({});
    show({ state: 'downloading', downloaded_bytes: 243675620, size_bytes: 1127141744 });
    expect(await screen.findByText('Downloading… 21%')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '21');
    expect(screen.getByText('1.1 GB')).toBeInTheDocument();
  });

  it('lets you try, use or delete a downloaded model, asking before deleting', async () => {
    const calls = mockFetch({
      [`POST ${URL}/activate`]: OK,
      [`DELETE ${URL}`]: { status: 204, body: null },
    });
    let tried = false;
    show({ state: 'ready' }, () => (tried = true));
    await userEvent.click(await screen.findByRole('button', { name: 'Try' }));
    expect(tried).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Use this one' }));
    await waitFor(() => expect(calls.map((c) => c.path)).toContain(`${URL}/activate`));
    await userEvent.click(screen.getByRole('button', { name: 'Delete Multilingual E5 small' }));
    expect(screen.getByText(/You can download it again/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
  });

  it('explains why a download failed and offers it again', async () => {
    mockFetch({});
    show({ state: 'failed', error: 'The download stopped: timeout. Try again.' });
    expect(await screen.findByText(/The download stopped/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download' })).toBeInTheDocument();
  });
});
