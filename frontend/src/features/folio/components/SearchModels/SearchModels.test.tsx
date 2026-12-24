import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { SearchModels } from '.';

const model = (over: object) => ({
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
  ...over,
});
const off = { enabled: false, url: 'http://127.0.0.1:11434', answers: false, error: null };
const list = (models: { id: string; active: boolean }[], embedded: object | null = null) => ({
  status: 200,
  body: { models, active: models.find((m) => m.active)?.id ?? null, embedded, ollama: off },
});

describe('SearchModels', () => {
  it('tries a downloaded model on the docs, then uses it', async () => {
    const calls = mockFetch({
      'GET /api/v1/admin/embeddings': list([model({ state: 'ready' })]),
      'POST /api/v1/folio/search/try': {
        status: 200,
        body: {
          model: 'multilingual-e5-small',
          latency_ms: 42,
          items: [{ node_id: 'n1', title: 'Docker guidelines', description: 'How.', score: 0.912 }],
        },
      },
      'POST /api/v1/admin/embeddings/multilingual-e5-small/activate': {
        status: 200,
        body: list([model({ state: 'ready', active: true })]).body,
      },
    });
    renderWithProviders(<SearchModels />);
    await userEvent.click(await screen.findByRole('button', { name: 'Try' }));
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('Docker guidelines')).toBeInTheDocument();
    expect(screen.getByText('0.91')).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/api/v1/folio/search/try')?.body).toEqual({
      model: 'multilingual-e5-small',
      q: 'the Docker guidelines',
      limit: 5,
    });
    await userEvent.click(screen.getByRole('button', { name: 'Use this one' }));
    await waitFor(() => expect(calls.some((c) => c.path.endsWith('/activate'))).toBe(true));
  });

  it('shows the re-embedding progress of the model in use', async () => {
    mockFetch({
      'GET /api/v1/admin/embeddings': list([model({ state: 'ready', active: true })], {
        done: 3,
        total: 10,
      }),
    });
    renderWithProviders(<SearchModels />);
    expect(await screen.findByText('Recalculating vectors')).toBeInTheDocument();
    expect(screen.getByText('3 of 10 sections')).toBeInTheDocument();
    expect(screen.getByText('In use')).toBeInTheDocument();
    expect(screen.getByText(/search keeps using the previous model/)).toBeInTheDocument();
  });

  it('tells people who are not instance admins', async () => {
    mockFetch({
      'GET /api/v1/admin/embeddings': {
        status: 403,
        body: { status: 403, detail: 'Instance admins only', errors: [] },
      },
    });
    renderWithProviders(<SearchModels />);
    expect(await screen.findByText(/Only instance admins/)).toBeInTheDocument();
  });
});
