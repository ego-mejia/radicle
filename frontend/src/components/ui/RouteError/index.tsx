import { useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { serverDown } from '../../../services/api/client';
import { Button } from '../Button';
import { EmptyState } from '../EmptyState';
import * as S from './style';

/** What a whole page shows when its route could not load, e.g. the database is down (RAD-179). */
export function RouteError({ error, reset }: ErrorComponentProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const down = serverDown(error);
  const retry = () => {
    reset();
    void router.invalidate();
  };
  return (
    <S.Page>
      <EmptyState
        plant="seed"
        title={down ? t('common.unreachable') : t('common.unknownError')}
        text={down ? t('common.unreachableHelp') : undefined}
        action={<Button onClick={retry}>{t('common.retry')}</Button>}
      />
    </S.Page>
  );
}
