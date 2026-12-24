import { useTranslation } from 'react-i18next';
import { useErrorMessage } from '../../../hooks/useErrorMessage';
import { isApiError } from '../../../services/api/client';

/** What GitHub answered, in the person's language; anything else as the API says it. */
export function useGitHubError(): (error: unknown) => string {
  const { t, i18n } = useTranslation();
  const message = useErrorMessage();
  return (error) => {
    const code = isApiError(error) ? error.problem.type.split('/').at(-1) : '';
    const key = `github.problems.${code}`;
    return code && i18n.exists(key) ? t(key as 'github.problems.github_token') : message(error);
  };
}
