import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useToast } from '../../../hooks/useToast';
import { githubKeys } from '../../../services/api/github';
import { useGitHubError } from './useGitHubError';

/** A change that refreshes whatever shows GitHub: the project's tab and its tickets. `quiet`
 * leaves the error to the form that called it. */
export function useGitHubMutation<V, R>(
  fn: (vars: V) => Promise<R>,
  onDone?: (result: R) => void,
  { quiet = false } = {},
) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const message = useGitHubError();
  return useMutation({
    mutationFn: fn,
    onSuccess: (result) => onDone?.(result),
    onError: (error) => !quiet && toast(message(error), 'error'),
    // After an error too: a failed reading leaves its reason on the connection.
    onSettled: () => queryClient.invalidateQueries({ queryKey: githubKeys.all }),
  });
}
