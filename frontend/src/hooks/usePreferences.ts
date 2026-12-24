import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchPreferences, patchPreferences, workKeys } from '../services/api/work';
import type { Preferences } from '../services/api/types';
import { useMe } from './useMe';

/** Server-side preferences of the signed-in person (people only; agents have none). */
export function usePreferences() {
  const me = useMe();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: workKeys.preferences,
    queryFn: fetchPreferences,
    enabled: me.kind === 'human',
    staleTime: Infinity,
  });
  const save = useMutation({
    mutationFn: (changes: Partial<Preferences>) => patchPreferences(changes),
    // The cache changes right away: a screen that mounts before the answer applies the new
    // values, not the old ones. A load still on its way is cancelled first, or its older
    // values would land after the change and undo it.
    onMutate: async (changes) => {
      await queryClient.cancelQueries({ queryKey: workKeys.preferences });
      queryClient.setQueryData<Preferences>(workKeys.preferences, (old) =>
        old ? { ...old, ...changes } : old,
      );
    },
    onSuccess: (prefs) => queryClient.setQueryData(workKeys.preferences, prefs),
    onError: () => void queryClient.invalidateQueries({ queryKey: workKeys.preferences }),
  });
  return { prefs: query.data, save: save.mutate };
}
