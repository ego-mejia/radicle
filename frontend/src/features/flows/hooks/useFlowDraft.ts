import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isApiError } from '../../../services/api/client';
import { fetchFlow, flowKeys, saveFlowDraft, type FlowDetail } from '../../../services/api/flows';
import type { Definition } from '../lib/definition';
import { placed } from '../lib/layout';
import { same } from '../lib/same';
import { useHistory } from './useHistory';

/** How long after a change it saves. */
export const SAVE_AFTER = 900;

type Options = {
  /** The server's copy, read again every few seconds. */
  flow: FlowDetail;
  project?: string;
  canEdit: boolean;
  /** Whether the server would store it; until then it waits here. */
  ready: (d: Definition) => boolean;
  /** Someone else's change just came in. */
  onOutside: () => void;
};

const shownOf = (flow: FlowDetail) => placed(flow.definition!);

/** The draft on screen: it saves by itself a moment after each change, takes in what others
 * change meanwhile (your Claude, over MCP) and never writes over it without asking. */
export function useFlowDraft({ flow, project, canEdit, ready, onOutside }: Options) {
  const client = useQueryClient();
  const history = useHistory(shownOf(flow));
  const { now, change } = history;
  // The server's copy this work starts from: when it changed, and how it looks here.
  const [base, setBase] = useState(() => ({ at: flow.updated_at, shown: now }));

  const save = useMutation({
    mutationFn: async (definition: Definition) => {
      const saved = await saveFlowDraft(flow.slug, project, { definition, since: base.at });
      return { definition, saved, fresh: await fetchFlow(flow.slug, project) };
    },
    onSuccess: ({ definition, saved, fresh }) => {
      // Someone may have changed it right after: then it comes in as any outside change.
      const mine = same(saved.definition as Definition, fresh.definition);
      setBase({ at: mine ? fresh.updated_at : base.at, shown: definition });
      client.setQueryData(flowKeys.detail(flow.slug, project), fresh);
      void client.invalidateQueries({ queryKey: [...flowKeys.all, 'list'] });
    },
    onError: (error) => {
      if (isApiError(error, 409))
        void client.invalidateQueries({ queryKey: flowKeys.detail(flow.slug, project) });
    },
  });
  const { mutate, reset, isPending, error } = save;

  const dirty = canEdit && !same(now, base.shown);
  // A slow answer may bring a copy older than the one just saved.
  const moved =
    !isPending && flow.updated_at !== base.at && Date.parse(flow.updated_at) >= Date.parse(base.at);

  const adopt = useCallback(() => {
    reset();
    const shown = shownOf(flow);
    setBase({ at: flow.updated_at, shown });
    change((d) => (same(d, shown) ? d : shown));
  }, [reset, flow, change]);

  useEffect(() => {
    if (!moved || dirty) return;
    if (!same(shownOf(flow), now)) onOutside();
    adopt();
  }, [moved, dirty, flow, now, adopt, onOutside]);

  const canSave = dirty && !moved && ready(now);
  useEffect(() => {
    if (!canSave || isPending || error) return;
    const timer = window.setTimeout(() => mutate(now), SAVE_AFTER);
    return () => window.clearTimeout(timer);
  }, [canSave, isPending, error, mutate, now]);

  // What was still waiting when the person left the page.
  const leave = useRef<() => void>(() => undefined);
  leave.current = () => {
    if (!canSave || isPending) return;
    saveFlowDraft(flow.slug, project, { definition: now, since: base.at }).then(
      () => client.invalidateQueries({ queryKey: flowKeys.all }),
      () => undefined,
    );
  };
  useEffect(() => () => leave.current(), []);

  const edit: typeof change = useCallback(
    (f, typing) => {
      reset();
      change(f, typing);
    },
    [change, reset],
  );

  return {
    ...history,
    change: edit,
    dirty,
    saving: isPending,
    /** Why the server did not take the last save. */
    error: isApiError(error, 409) ? null : error,
    retry: () => mutate(now),
    /** Both changed: the person says which one stays. */
    conflict: moved && dirty,
    keepMine: () => {
      reset();
      setBase({ at: flow.updated_at, shown: shownOf(flow) });
    },
    takeTheirs: adopt,
  };
}
