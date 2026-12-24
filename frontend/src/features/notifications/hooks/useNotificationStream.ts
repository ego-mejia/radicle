import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { notificationKeys, STREAM_URL } from '../../../services/api/notifications';

const MAX_DELAY = 30_000;

/**
 * Listens to the server's notification stream and refreshes the bell when one arrives.
 * A dropped connection reconnects after 1 s, 2 s, 4 s… up to 30 s; without EventSource
 * (tests, old browsers) the list falls back to its polling interval.
 *
 * Only a page you can see keeps the stream: browsers allow six connections per site, and with
 * one held by every tab, or by pages kept for the Back button, the seventh loads forever.
 */
export function useNotificationStream() {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    let source: EventSource | null = null;
    let delay = 1_000;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const refresh = () => void queryClient.invalidateQueries({ queryKey: notificationKeys.list });

    const connect = () => {
      timer = undefined;
      source = new EventSource(STREAM_URL, { withCredentials: true });
      source.addEventListener('ready', () => {
        delay = 1_000;
      });
      source.addEventListener('notification', refresh);
      source.onerror = () => {
        source?.close();
        source = null;
        timer = setTimeout(connect, delay);
        delay = Math.min(delay * 2, MAX_DELAY);
      };
    };
    const stop = () => {
      clearTimeout(timer);
      timer = undefined;
      source?.close();
      source = null;
    };
    const follow = () => {
      if (document.visibilityState === 'hidden') return stop();
      if (source || timer) return;
      delay = 1_000;
      refresh(); // what arrived while nobody was looking
      connect();
    };

    if (document.visibilityState !== 'hidden') connect();
    document.addEventListener('visibilitychange', follow);
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', follow);
    return () => {
      document.removeEventListener('visibilitychange', follow);
      window.removeEventListener('pagehide', stop);
      window.removeEventListener('pageshow', follow);
      stop();
    };
  }, [queryClient]);
}
