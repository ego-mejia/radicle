import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ButtonLink } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { customViewKeys, fetchCustomViews } from '../../../../services/api/customViews';
import { ImportButton } from '../../../agents/components/ImportButton';
import { AskView } from '../../components/AskView';
import { ViewCard } from '../../components/ViewCard';
import * as S from './style';

/** /views: the views you saved and the ones shared with you (RAD-178). */
export function CustomViewsView() {
  const { t } = useTranslation();
  const { data, error, isPending, refetch } = useQuery({
    queryKey: customViewKeys.list,
    queryFn: fetchCustomViews,
  });
  if (isPending) return <PageSpinner />;
  if (!data) {
    return (
      <LoadFailed error={error} notFound={t('customViews.none')} onRetry={() => void refetch()} />
    );
  }
  return (
    <S.Page>
      <PageTitle
        title={t('customViews.title')}
        subtitle={t('customViews.intro')}
        actions={
          <S.Actions>
            <ImportButton />
            <ButtonLink to="/views/new" variant="primary" data-tour="views.new">
              <Plus aria-hidden />
              {t('customViews.new')}
            </ButtonLink>
          </S.Actions>
        }
      />
      <AskView />
      {data.length ? (
        <S.Grid aria-label={t('customViews.title')}>
          {data.map((view) => (
            <ViewCard key={view.id} view={view} />
          ))}
        </S.Grid>
      ) : (
        <EmptyState plant="pot" title={t('customViews.none')} text={t('customViews.noneHelp')} />
      )}
    </S.Page>
  );
}
