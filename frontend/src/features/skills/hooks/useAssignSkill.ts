import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useErrorMessage } from '../../../hooks/useErrorMessage';
import { useToast } from '../../../hooks/useToast';
import { agentKeys } from '../../../services/api/agents';
import { assignSkill, skillKeys } from '../../../services/api/skills';

type Give = { slug: string; handle: string; on: boolean };

/** Gives a skill to an agent or takes it away. It also shows in the agent's history. */
export function useAssignSkill() {
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ slug, handle, on }: Give) => assignSkill(slug, handle, on),
    onSuccess: (_, { handle }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: skillKeys.all }),
        queryClient.invalidateQueries({ queryKey: agentKeys.history(handle) }),
      ]),
    onError: (e) => toast(errorMessage(e), 'error'),
  });
}
