import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ViewBlocksApp } from '.';

const note = {
  id: 'note',
  group: 'actions',
  description: 'A short remark',
  schema: { properties: {} },
  example: { type: 'note', text: 'Three tickets are late.' },
};

let sent: { id?: number; method?: string; params?: Record<string, unknown> }[] = [];
const fromHost = (data: object) =>
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', { source: window, data: { jsonrpc: '2.0', ...data } }),
    );
  });

describe('ViewBlocksApp', () => {
  beforeEach(() => {
    sent = [];
    vi.spyOn(window.parent, 'postMessage').mockImplementation((m) => void sent.push(m));
  });
  afterEach(() => vi.restoreAllMocks());

  it('greets the host, takes its theme and draws the tool result as the catalog', async () => {
    const { container } = render(<ViewBlocksApp />);
    const init = sent[0];
    expect(init?.method).toBe('ui/initialize');
    expect(screen.getByText('Waiting for the block kit…')).toBeInTheDocument();
    fromHost({ id: init?.id, result: { hostContext: { theme: 'dark' } } });
    await vi.waitFor(() => expect(sent.at(-1)?.method).toBe('ui/notifications/initialized'));
    expect(container.querySelector('main')).toHaveAttribute('data-mode', 'dark');

    fromHost({
      method: 'ui/notifications/tool-result',
      params: { structuredContent: { groups: ['actions'], items: [note] } },
    });
    expect(await screen.findByRole('list', { name: 'Blocks' })).toHaveTextContent('Note');
    fromHost({ method: 'ui/notifications/host-context-changed', params: { theme: 'light' } });
    expect(container.querySelector('main')).toHaveAttribute('data-mode', 'light');
  });

  it('shows the error when the tool failed, and answers pings', async () => {
    render(<ViewBlocksApp />);
    fromHost({ id: 'p1', method: 'ping', params: {} });
    expect(sent.at(-1)).toMatchObject({ id: 'p1', result: {} });
    fromHost({
      method: 'ui/notifications/tool-result',
      params: { isError: true, content: [{ text: "Unknown block 'chart'." }] },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent("Unknown block 'chart'.");
  });
});
