import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { notificationKeys } from '../../../services/api/notifications';
import { makeClient, renderWithProviders } from '../../../test/renderWithProviders';
import { useNotificationStream } from './useNotificationStream';

class FakeStream extends EventTarget {
  static open: FakeStream[] = [];
  onerror: (() => void) | null = null;
  constructor() {
    super();
    FakeStream.open.push(this);
  }
  close() {
    FakeStream.open = FakeStream.open.filter((s) => s !== this);
  }
}

function look(state: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
}

function Bell() {
  useNotificationStream();
  return <p>bell</p>;
}

async function setup() {
  const client = makeClient();
  const refreshed = vi.spyOn(client, 'invalidateQueries');
  const view = renderWithProviders(<Bell />, client);
  await screen.findByText('bell');
  return { ...view, refreshed };
}

describe('useNotificationStream', () => {
  beforeEach(() => {
    FakeStream.open = [];
    vi.stubGlobal('EventSource', FakeStream);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('refreshes the bell when something arrives, and closes when it leaves', async () => {
    const { refreshed, unmount } = await setup();
    expect(FakeStream.open).toHaveLength(1);
    act(() => void FakeStream.open[0]!.dispatchEvent(new Event('notification')));
    expect(refreshed).toHaveBeenCalledWith({ queryKey: notificationKeys.list });
    unmount();
    expect(FakeStream.open).toHaveLength(0);
  });

  it('holds no connection in a tab nobody sees, and catches up when you come back', async () => {
    const { refreshed } = await setup();
    look('hidden');
    expect(FakeStream.open).toHaveLength(0);
    expect(refreshed).not.toHaveBeenCalled();
    look('visible');
    look('visible');
    expect(FakeStream.open).toHaveLength(1);
    expect(refreshed).toHaveBeenCalledTimes(1);
  });

  it('lets go of the connection when the page is left, and takes it again with Back', async () => {
    await setup();
    act(() => void window.dispatchEvent(new Event('pagehide')));
    expect(FakeStream.open).toHaveLength(0);
    act(() => void window.dispatchEvent(new Event('pageshow')));
    expect(FakeStream.open).toHaveLength(1);
  });

  it('reconnects after a drop, but not while hidden', async () => {
    await setup();
    vi.useFakeTimers();
    act(() => FakeStream.open[0]!.onerror!());
    expect(FakeStream.open).toHaveLength(0);
    act(() => void vi.advanceTimersByTime(1_000));
    expect(FakeStream.open).toHaveLength(1);
    act(() => FakeStream.open[0]!.onerror!());
    look('hidden');
    act(() => void vi.advanceTimersByTime(60_000));
    expect(FakeStream.open).toHaveLength(0);
  });
});
