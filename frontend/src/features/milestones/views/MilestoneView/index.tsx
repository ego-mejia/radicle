import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { ChevronLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BlockView } from '../../../../components/blocks/BlockView';
import { Badge } from '../../../../components/ui/Badge';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { formatDate } from '../../../../lib/format';
import { can } from '../../../../lib/permissions';
import { fetchMilestoneWaves, waveKeys, wavesView } from '../../../../services/api/milestoneWaves';
import { ProjectHeader } from '../../../projects/components/ProjectHeader';
import { useProject } from '../../../projects/hooks/useProject';
import { WavesBoard } from '../../components/WavesBoard';
import * as S from './style';

/** One milestone: its figures and its tickets in waves. */
export function MilestoneView() {
  const { t, i18n } = useTranslation();
  const { key, name } = useParams({ from: '/app/p/$key/milestones/$name' });
  const projectKey = key.toUpperCase();
  const { data: project } = useProject(projectKey);
  const plan = useQuery({
    queryKey: [...waveKeys.milestone(projectKey, name), i18n.language],
    queryFn: () => fetchMilestoneWaves(projectKey, name, i18n.language),
  });
  if (plan.isPending || (!project && !plan.error)) return <PageSpinner />;
  if (!plan.data || !project)
    return (
      <LoadFailed
        error={plan.error}
        notFound={t('milestones.notFound')}
        onRetry={() => void plan.refetch()}
      />
    );
  const { figures, waves } = wavesView(plan.data);
  const milestone = project.milestones.find((m) => m.name === plan.data.milestone);
  return (
    <>
      <ProjectHeader project={project} />
      <S.Back>
        <Link to="/p/$key/milestones" params={{ key: projectKey }}>
          <ChevronLeft aria-hidden />
          {t('nav.milestones')}
        </Link>
      </S.Back>
      <S.Title>
        <h2>{plan.data.milestone}</h2>
        {milestone?.status === 'closed' && <Badge>{t('milestones.closed')}</Badge>}
        {milestone?.target_date && (
          <span>{t('milestones.target', { date: formatDate(milestone.target_date) })}</span>
        )}
      </S.Title>
      <BlockView block={figures} />
      <S.Body>
        {waves && (
          <WavesBoard plan={plan.data} block={waves} canMove={can(project, 'ticket.edit')} />
        )}
      </S.Body>
    </>
  );
}
