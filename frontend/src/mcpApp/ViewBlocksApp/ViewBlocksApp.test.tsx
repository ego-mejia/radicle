import { act, fireEvent, render, screen } from '@testing-library/react';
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

  it('draws a view made of kit blocks, like where you left off in the notebook', async () => {
    render(<ViewBlocksApp />);
    const blocks = [
      { type: 'note', tone: 'ok', text: 'Ayer cerraste 2. Hoy vence 1.' },
      { type: 'tiles', items: [{ label: 'Pendientes', value: 4 }] },
    ];
    fromHost({
      method: 'ui/notifications/tool-result',
      params: { structuredContent: { title: 'Tu libreta · 2026-12-22', blocks } },
    });
    expect(await screen.findByRole('heading', { name: 'Tu libreta · 2026-12-22' })).toBeVisible();
    expect(screen.getByText('Ayer cerraste 2. Hoy vence 1.')).toBeInTheDocument();
    expect(screen.getByText('Pendientes')).toBeInTheDocument();
  });

  it('opens the link of a branch through the chat', async () => {
    render(<ViewBlocksApp />);
    fromHost({ id: sent[0]?.id, result: { hostCapabilities: { openLinks: {} } } });
    await vi.waitFor(() => expect(sent.at(-1)?.method).toBe('ui/notifications/initialized'));
    const url = 'https://github.com/monica/shop/pull/12';
    const part = { branch: 'feat/pay', base: 'main', title: 'Pay', state: 'ready', url };
    const rows = [{ title: 'Pay by card', state: 'ready', parts: [part] }];
    const blocks = [{ type: 'branches', trunk: 'main', bases: [{ branch: 'main', rows }] }];
    fromHost({
      method: 'ui/notifications/tool-result',
      params: { structuredContent: { blocks } },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Pay by card' }));
    // It isn't followed here: the click was stopped.
    expect(fireEvent.click(screen.getByRole('link', { name: 'feat/pay' }))).toBe(false);
    expect(sent.at(-1)).toMatchObject({ method: 'ui/open-link', params: { url } });
  });
});
