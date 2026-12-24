import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from 'styled-components';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VisualCard } from '../../components/blocks/types';
import { themes } from '../../styles/theme';
import { callTool, openLink, say, type Allowed } from '../useHost';
import { ChatVisuals } from '.';

vi.mock('../useHost', () => ({ callTool: vi.fn(), openLink: vi.fn(), say: vi.fn() }));

const items: VisualCard[] = [
  {
    id: 'p1.aa',
    title: 'Card payment',
    kind: 'diagram',
    page: 'How we charge',
    url: 'http://radicle.test/folio/p/p1',
  },
  { id: 'p2.bb', title: 'Shop logo', kind: 'image' },
  { id: 'p3.cc', title: 'Gone', kind: 'chart' },
];
const all: Allowed = { tools: true, message: true, links: true };
const show = (can: Allowed) =>
  render(
    <ThemeProvider theme={themes.light}>
      <ChatVisuals items={items} can={can} />
    </ThemeProvider>,
  ).container;

describe('ChatVisuals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(say).mockResolvedValue({});
    vi.mocked(openLink).mockResolvedValue({});
    vi.mocked(callTool).mockImplementation((_, { id }) => {
      if (id === 'p1.aa')
        return Promise.resolve({
          block: { type: 'diagram', attrs: { source: 'graph LR; Cart-->Bank' } },
        });
      if (id === 'p2.bb')
        return Promise.resolve({
          block: { type: 'image', attrs: { assetId: 'a1' } },
          thumbnail: 'data:image/webp;base64,x',
        });
      return Promise.reject(new Error('There is no visual'));
    });
  });

  it('draws each card with its own call; one that fails keeps its words', async () => {
    const view = show(all);
    expect(await screen.findByText('Bank')).toBeInTheDocument();
    expect(view.querySelector('img')).toHaveAttribute('src', 'data:image/webp;base64,x');
    expect(callTool).toHaveBeenCalledWith('get_visual', { id: 'p3.cc', thumbnail: true });
    expect(screen.getByRole('button', { name: 'Gone' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'How we charge' }));
    expect(openLink).toHaveBeenCalledWith('http://radicle.test/folio/p/p1');
  });

  it('tells the agent which one the person picked, or that none is', async () => {
    show(all);
    await userEvent.click(screen.getByRole('button', { name: 'Card payment' }));
    expect(say).toHaveBeenCalledWith('It is this visual: “Card payment” (p1.aa).');
    expect(await screen.findByText('Your agent knows: you picked Card payment.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Card payment' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(screen.getByRole('button', { name: 'None of these' }));
    expect(say).toHaveBeenLastCalledWith('None of those visuals is the one I mean.');
    expect(await screen.findByText('Your agent knows: none of these.')).toBeVisible();
  });

  it('says what to write when the chat takes no messages from a view', async () => {
    show({ tools: false, message: false, links: false });
    expect(callTool).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Shop logo' }));
    expect(say).not.toHaveBeenCalled();
    expect(
      await screen.findByText('Tell your agent: It is this visual: “Shop logo” (p2.bb).'),
    ).toBeVisible();
  });
});
