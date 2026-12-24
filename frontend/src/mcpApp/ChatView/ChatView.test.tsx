import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from 'styled-components';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { composed, PROGRESS, SPEC } from '../../features/customViews/test/fixtures';
import { lightTheme } from '../../styles/theme';
import { ChatView } from '.';
import * as host from '../useHost';

const { title, range, subtitle, query, spec, blocks } = PROGRESS;
const START = { title, range, subtitle, query, spec, blocks };
const setup = (start: React.ComponentProps<typeof ChatView>['start'] = START) => {
  render(
    <ThemeProvider theme={lightTheme}>
      <ChatView start={start} lang="es" />
    </ThemeProvider>,
  );
  return userEvent.setup();
};

describe('ChatView', () => {
  let call: MockInstance<typeof host.callTool>;
  beforeEach(() => {
    call = vi.spyOn(host, 'callTool').mockImplementation(async (name, args) => {
      if (name === 'compose_view') return composed(args) as never;
      return { id: 'v9' } as never;
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('works out the month and the blocks you add with the tools of the agent', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Month' }));
    expect(await screen.findByText('Nov 27 to Dec 24')).toBeInTheDocument();
    const args = { title: 'My progress', query: 'project = PA', range: 'month', lang: 'es' };
    expect(call).toHaveBeenLastCalledWith('compose_view', { ...args, blocks: SPEC });
    await user.click(screen.getByRole('button', { name: 'Change its blocks' }));
    await user.click(screen.getByRole('button', { name: 'Add a block' }));
    await user.click(screen.getByRole('button', { name: /^Line/ }));
    expect(await screen.findByText('drawn line')).toBeInTheDocument();
  });

  it('saves it only after a yes, and then asks before changing it', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Save as a view' }));
    expect(screen.getByRole('group', { name: /with 3 blocks/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Not now' }));
    expect(call).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Save as a view' }));
    await user.click(screen.getByRole('button', { name: 'Yes, save it' }));
    expect(await screen.findByText(/Saved in Views/)).toBeInTheDocument();
    expect(call).toHaveBeenLastCalledWith('save_view', { title, range, query, blocks: SPEC });
    expect(screen.queryByRole('button', { name: 'Save as a view' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Change its blocks' }));
    await user.click(screen.getByRole('button', { name: 'Take out Late' }));
    await user.click(await screen.findByRole('button', { name: 'Save changes' }));
    await user.click(screen.getByRole('button', { name: 'Yes, save it' }));
    expect(await screen.findByText(/is up to date in Radicle/)).toBeInTheDocument();
    const left = [SPEC[0], SPEC[2]];
    expect(call).toHaveBeenLastCalledWith('update_view', { view: 'v9', blocks: left });
  });

  it('says what the tool answered when it fails', async () => {
    const user = setup({ ...START, id: 'v1', mine: true });
    expect(screen.queryByRole('button', { name: /^Save/ })).not.toBeInTheDocument();
    call.mockRejectedValue(new Error('You are signed out.'));
    await user.click(screen.getByRole('button', { name: 'Month' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You are signed out.');
    expect(screen.getByText('Dec 18 to Dec 24')).toBeInTheDocument();
  });
});

describe('callTool', () => {
  it('asks the host and gives back what the tool returned, or its error', async () => {
    const sent: { id?: number }[] = [];
    vi.spyOn(window.parent, 'postMessage').mockImplementation((m) => void sent.push(m));
    const answer = (result: object) =>
      act(() => {
        const data = { jsonrpc: '2.0', id: sent.at(-1)?.id, result };
        window.dispatchEvent(new MessageEvent('message', { source: window, data }));
      });
    const Host = () => {
      host.useHost();
      return null;
    };
    render(<Host />);
    const ok = host.callTool('show_view', { view: 'x' });
    expect(sent.at(-1)).toMatchObject({
      method: 'tools/call',
      params: { name: 'show_view', arguments: { view: 'x' } },
    });
    answer({ structuredContent: { id: 'v1' } });
    await expect(ok).resolves.toEqual({ id: 'v1' });
    const bad = host.callTool('show_view', { view: 'x' });
    answer({ isError: true, content: [{ text: 'No saved view is called x.' }] });
    await expect(bad).rejects.toThrow('No saved view is called x.');
    vi.restoreAllMocks();
  });
});
