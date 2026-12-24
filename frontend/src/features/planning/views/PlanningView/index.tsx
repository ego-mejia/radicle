import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { Tabs } from '../../../../components/ui/Tabs';
import { isoPlus } from '../../../../lib/sprints';
import { fetchPlanning, planningKeys } from '../../../../services/api/planning';
import { fetchProjects, projectKeys } from '../../../../services/api/projects';
import { ViaMcp } from '../../../agents/components/ViaMcp';
import { MilestonesTab } from '../../components/MilestonesTab';
import { ProjectPicker } from '../../components/ProjectPicker';
import { Roadmap } from '../../components/Roadmap';
import { SprintsTab } from '../../components/SprintsTab';
import {
  PLANNING_TABS,
  planningTab,
  projectTones,
  selectedKeys,
  type PlanningTab,
} from '../../lib/projects';
import * as S from './style';

/** /planning (RAD-187): roadmap, milestones and sprints of every project you can see, or of
 * the ones you pick. Projects and tab live in the URL (`?p=RAD,VG&tab=sprints`), so a link opens the
 * same view. */
export function PlanningView() {
  const { t } = useTranslation();
  const search = useSearch({ strict: false }) as { p?: string; tab?: string };
  const navigate = useNavigate();
  const { data: projects, isPending } = useQuery({
    queryKey: projectKeys.list(false),
    queryFn: () => fetchProjects(false),
  });
  const available = (projects ?? []).map((p) => p.key);
  const selected = selectedKeys(search.p, available);
  const tab = planningTab(search.tab);
  const plan = useQuery({
    queryKey: planningKeys.data(selected),
    queryFn: () => fetchPlanning(selected),
    enabled: available.length > 0,
  });
  const go = (next: { p?: string; tab?: string }) =>
    void navigate({ to: '/planning', search: { p: search.p, tab: search.tab, ...next } });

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
      <ProjectPicker
        projects={projects}
        selected={selected}
        tones={tones}
        onChange={(p) => go({ p })}
      />
      <Tabs<PlanningTab>
        label={t('planning.tabs')}
        value={tab}
        onChange={(id) => go({ tab: id === PLANNING_TABS[0] ? undefined : id })}
        tabs={PLANNING_TABS.map((id) => ({ id, label: t(`planning.tab.${id}`) }))}
      />
      {plan.isPending ? (
        <PageSpinner />
      ) : !plan.data ? (
        <LoadFailed
          error={plan.error}
          notFound={t('planning.noMilestones')}
          onRetry={() => void plan.refetch()}
        />
      ) : tab === 'sprints' ? (
        <SprintsTab sprints={plan.data.sprints} tones={tones} />
      ) : tab === 'milestones' ? (
        <MilestonesTab milestones={plan.data.milestones} tones={tones} />
      ) : (
        <Roadmap milestones={plan.data.milestones} tones={tones} today={isoPlus(0)} />
      )}
    </S.Page>
  );
}
