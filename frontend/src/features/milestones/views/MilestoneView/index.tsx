import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { ChevronLeft, Waypoints } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BlockView } from '../../../../components/blocks/BlockView';
import { Badge } from '../../../../components/ui/Badge';
import { ButtonLink } from '../../../../components/ui/Button';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { Tabs } from '../../../../components/ui/Tabs';
import { useSuiteApps } from '../../../../hooks/useSuiteApps';
import { formatDate } from '../../../../lib/format';
import { can } from '../../../../lib/permissions';
import { fetchMilestoneWaves, waveKeys, wavesView } from '../../../../services/api/milestoneWaves';
import { ProjectHeader } from '../../../projects/components/ProjectHeader';
import { useProject } from '../../../projects/hooks/useProject';
import { LoadPanel } from '../../components/LoadPanel';
import { MilestonePlan } from '../../components/MilestonePlan';
import { WavesBoard } from '../../components/WavesBoard';
import * as S from './style';

/** One milestone: its figures, its plan, its tickets in waves and how long each one takes. */
export function MilestoneView() {
  const { t, i18n } = useTranslation();
  const { key, name } = useParams({ from: '/app/p/$key/milestones/$name' });
  const { tab: open } = useSearch({ from: '/app/p/$key/milestones/$name' });
  const navigate = useNavigate();
  const projectKey = key.toUpperCase();
  const { data: project } = useProject(projectKey);
  const apps = useSuiteApps();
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
  const { figures, waves, load } = wavesView(plan.data);
  const hasDocs = apps.includes('folio');
  // Its plan may come before its tickets.
  const tab = open === 'plan' || !waves ? 'plan' : (open ?? 'waves');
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
        <ButtonLink
          size="sm"
          to="/planning"
          search={{ tab: 'canvas', m: `${projectKey}/${plan.data.milestone}` }}
        >
          <Waypoints aria-hidden />
          {t('milestones.waves.canvas')}
        </ButtonLink>
      </S.Title>
      <BlockView block={figures} />
      <S.Body>
        {(waves || hasDocs) && (
          <>
            <Tabs
              label={t('milestones.waves.tabs')}
              value={tab}
              tabs={[
                ...(hasDocs ? [{ id: 'plan' as const, label: t('milestones.plan.tab') }] : []),
                ...(waves
                  ? [
                      {
                        id: 'waves' as const,
                        label: t('milestones.waves.tab'),
                        count: plan.data.waves.length,
                      },
                      { id: 'load' as const, label: t('milestones.waves.load') },
                    ]
                  : []),
              ]}
              onChange={(next) =>
                void navigate({
                  to: '/p/$key/milestones/$name',
                  params: { key, name },
                  search: next === 'waves' ? {} : { tab: next },
                })
              }
            />
            {tab === 'plan' && hasDocs && (
              <MilestonePlan project={projectKey} milestone={plan.data.milestone} />
            )}
            {tab === 'load' && <LoadPanel plan={plan.data} blocks={load} />}
            {tab === 'waves' && waves && (
              <WavesBoard plan={plan.data} block={waves} canMove={can(project, 'ticket.edit')} />
            )}
          </>
        )}
      </S.Body>
    </>
  );
}
