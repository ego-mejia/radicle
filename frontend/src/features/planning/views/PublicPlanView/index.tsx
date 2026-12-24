import { useQuery } from '@tanstack/react-query';
import { useParams } from '@tanstack/react-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { formatDay } from '../../../../lib/format';
import { fetchPublicPlan, planViewKeys } from '../../../../services/api/planningViews';
import { ProjectsTable } from '../../components/ProjectsTable';
import { projectTones } from '../../lib/projects';
import * as S from './style';

/** A projects table by its public link: read-only, without an account or the app's bars. */
export function PublicPlanView() {
  const { t } = useTranslation();
  const { token } = useParams({ strict: false }) as { token: string };
  const plan = useQuery({
    queryKey: planViewKeys.public(token),
    queryFn: () => fetchPublicPlan(token),
    retry: false,
  });
  const name = plan.data?.name;
  useEffect(() => {
    if (name) document.title = name;
  }, [name]);

  if (plan.isPending) return <PageSpinner />;
  if (plan.isError)
    return (
      <S.Page>
        <EmptyState title={t('folio.public.notFound')} text={t('folio.public.notFoundText')} />
      </S.Page>
    );
  const { rows, columns, updated_at } = plan.data;
  return (
    <S.Page>
      <S.Head>
        <h1>{name}</h1>
        <S.Badge>{t('planning.public.badge')}</S.Badge>
        <p>{t('planning.public.updated', { date: formatDay(updated_at) })}</p>
      </S.Head>
      {rows.length ? (
        <ProjectsTable
          rows={rows}
          columns={columns}
          tones={projectTones(rows.map((r) => ({ key: r.project_key, color: r.project_color })))}
        />
      ) : (
        <EmptyState plant="seed" title={t('planning.public.empty')} />
      )}
    </S.Page>
  );
}
