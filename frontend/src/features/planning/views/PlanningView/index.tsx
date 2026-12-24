import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { fetchPlanning, planningKeys } from '../../../../services/api/planning';
import { fetchProjects, projectKeys } from '../../../../services/api/projects';
import { ViaMcp } from '../../../agents/components/ViaMcp';
import { ProjectPicker } from '../../components/ProjectPicker';
import { SprintsTab } from '../../components/SprintsTab';
import { projectTones, selectedKeys } from '../../lib/projects';
import * as S from './style';

/** /planning (RAD-187): the plan of every project you can see, or of the ones you pick. The
 * choice lives in the URL (`?p=RAD,VG`), so a link opens the same view. */
export function PlanningView() {
  const { t } = useTranslation();
  const search = useSearch({ strict: false }) as { p?: string };
  const navigate = useNavigate();
  const { data: projects, isPending } = useQuery({
    queryKey: projectKeys.list(false),
    queryFn: () => fetchProjects(false),
  });
  const available = (projects ?? []).map((p) => p.key);
  const selected = selectedKeys(search.p, available);
  const plan = useQuery({
    queryKey: planningKeys.data(selected),
    queryFn: () => fetchPlanning(selected),
    enabled: available.length > 0,
  });
  const pick = (p: string | undefined) => void navigate({ to: '/planning', search: { p } });

  if (isPending) return <PageSpinner />;
  if (!projects?.length) return <EmptyState plant="seed" title={t('nav.firstProject')} />;
  const tones = projectTones(available);
  const names = selected.length
    ? projects
        .filter((p) => selected.includes(p.key))
        .map((p) => p.name)
        .join(', ')
    : t('planning.allProjects');

  return (
    <S.Page>
      <PageTitle
        title={t('nav.planning')}
        subtitle={t('planning.subtitle', { projects: names })}
        actions={<ViaMcp tools={['get_planning']} />}
      />
      <ProjectPicker projects={projects} selected={selected} tones={tones} onChange={pick} />
      {plan.isPending ? (
        <PageSpinner />
      ) : !plan.data ? (
        <LoadFailed
          error={plan.error}
          notFound={t('planning.noSprints')}
          onRetry={() => void plan.refetch()}
        />
      ) : (
        <SprintsTab sprints={plan.data.sprints} tones={tones} />
      )}
    </S.Page>
  );
}
