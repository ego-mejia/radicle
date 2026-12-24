import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SearchModels } from '../..';
import { mockFetch, renderWithProviders } from '../../../../../../test/renderWithProviders';

const URL = 'http://127.0.0.1:11434';
const QWEN = 'ollama-qwen3-embedding-4b';
const model = (id: string, over: object = {}) => ({
  id,
  name: id === QWEN ? 'Qwen3 Embedding 4B' : 'EmbeddingGemma',
  repo: 'x/y',
  license: 'Apache-2.0',
  languages: 100,
  dims: 1536,
  size_bytes: 2496704041,
  default: false,
  runner: 'ollama',
  command: id === QWEN ? 'ollama pull qwen3-embedding:4b' : 'ollama pull embeddinggemma',
  state: 'available',
  downloaded_bytes: 0,
  error: null,
  active: false,
  downloaded_at: null,
  ...over,
});
const body = (ollama: object, models: object[], rest: object = {}) => ({
  status: 200,
  body: {
    models,
    active: null,
    embedded: null,
    ollama: { enabled: true, url: URL, answers: true, error: null, ...ollama },
    ...rest,
  },
});
const LIST = 'GET /api/v1/admin/embeddings';
const PUT = 'PUT /api/v1/admin/embeddings/ollama';

describe('OllamaCard', () => {
  afterEach(() => vi.restoreAllMocks());

  it('shows nothing of Ollama until it is turned on', async () => {
    const gemma = 'ollama-embeddinggemma';
    const calls = mockFetch({
      [LIST]: body({ enabled: false, answers: false }, [model(QWEN), model(gemma)]),
      [PUT]: body({}, [model(QWEN, { state: 'ready' }), model(gemma, { state: 'missing' })]),
    });
    renderWithProviders(<SearchModels />);
    const box = await screen.findByRole('checkbox', { name: 'Use the Ollama on this computer' });
    expect(box).not.toBeChecked();
    expect(screen.queryByText('Qwen3 Embedding 4B')).not.toBeInTheDocument();

    await userEvent.click(box);
    expect(await screen.findByText('Qwen3 Embedding 4B')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ enabled: true });
    expect(screen.getAllByText('2.5 GB')).toHaveLength(2);
    expect(screen.getByText('ollama pull embeddinggemma')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Use this one' })).toHaveLength(1);
  });

  it('copies the command that gets a missing model', async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    mockFetch({ [LIST]: body({}, [model(QWEN, { state: 'missing' })]) });
    renderWithProviders(<SearchModels />);
    await user.click(await screen.findByRole('button', { name: /^Copy ollama pull/ }));
    expect(write).toHaveBeenCalledWith('ollama pull qwen3-embedding:4b');
  });

  it('says what to do when Ollama does not answer, and checks again', async () => {
    const calls = mockFetch({
      [LIST]: body({ answers: false, error: 'closed' }, [model(QWEN, { active: true })], {
        active: QWEN,
        embedded: { done: 2, total: 9 },
      }),
      [PUT]: body({}, [model(QWEN, { active: true, state: 'ready' })]),
    });
    renderWithProviders(<SearchModels />);
    expect(await screen.findByText(/Open the Ollama app and press Check/)).toBeInTheDocument();
    expect(screen.getByText('2 of 9 sections')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stop using it' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    await waitFor(() => expect(screen.queryByText(/Open the Ollama app/)).not.toBeInTheDocument());
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ enabled: true, url: URL });
  });

  it('shows why an address is refused', async () => {
    mockFetch({
      [LIST]: body({}, [model(QWEN, { state: 'ready' })]),
      [PUT]: {
        status: 422,
        body: {
          status: 422,
          detail: '10.0.0.5 is not this computer.',
          errors: [{ field: 'url', message: 'not a local address' }],
        },
      },
    });
    renderWithProviders(<SearchModels />);
    const address = await screen.findByLabelText("Ollama's address");
    await userEvent.clear(address);
    await userEvent.type(address, 'http://10.0.0.5');
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(await screen.findByText(/only accepts the Ollama of this computer/)).toBeInTheDocument();
  });
});
