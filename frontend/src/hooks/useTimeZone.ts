import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { authKeys, fetchMe, updateMe } from '../services/api/auth';
import { notebookKeys } from '../services/api/notebook';

/** Tells the server this browser's time zone when it changes, so today, late and yesterday
 * mean the same there, in the notebook and for your MCP client. */
export function useTimeZone() {
  const client = useQueryClient();
  const { data: me } = useQuery({ queryKey: authKeys.me, queryFn: fetchMe, staleTime: 60_000 });
  const saved = me?.timezone;
  const loaded = me !== undefined;
  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!loaded || !zone || saved === zone) return;
    updateMe({ timezone: zone }).then(
      async (next) => {
        client.setQueryData(authKeys.me, next);
        // A first load still on its way was counted with the old zone, and invalidating
        // would settle for it: drop it, then ask again.
        await client.cancelQueries({ queryKey: notebookKeys.all });
        void client.invalidateQueries({ queryKey: notebookKeys.all });
      },
      // Days fall back to the instance's time zone; nothing the person has to act on.
      () => undefined,
    );
  }, [client, loaded, saved]);
}
