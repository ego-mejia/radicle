import { useTranslation } from 'react-i18next';
import { isApiError } from '../../../services/api/client';
import { Button } from '../Button';
import { EmptyState } from '../EmptyState';

type Props = {
  /** The query's error; null or undefined when it finished without data. */
  error: unknown;
  /** Shown when the server said it does not exist or you cannot see it. */
  notFound: string;
  onRetry: () => void;
};

/** A page that could not load. "Does not exist" only when the server said 404 or 403 (RAD-179). */
export function LoadFailed({ error, notFound, onRetry }: Props) {
  const { t } = useTranslation();
  if (error == null || isApiError(error, 404) || isApiError(error, 403)) {
    return <EmptyState plant="seed" title={notFound} />;
  }
  return (
    <EmptyState
      plant="seed"
      title={t('common.unreachable')}
      text={t('common.unreachableHelp')}
      action={<Button onClick={onRetry}>{t('common.retry')}</Button>}
    />
  );
}
