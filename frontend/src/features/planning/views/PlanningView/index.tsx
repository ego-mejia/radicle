import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { Tabs } from '../../../../components/ui/Tabs';
import { isoPlus } from '../../../../lib/sprints';
import { fetchPlanning, planningKeys } from '../../../../services/api/planning';
import { fetchProjects, projectKeys } from '../../../../services/api/projects';
import { ViaMcp } from '../../../agents/components/ViaMcp';
import { CanvasTab } from '../../components/CanvasTab';
import { MilestonesTab } from '../../components/MilestonesTab';
import { ProjectPicker } from '../../components/ProjectPicker';
import { Roadmap } from '../../components/Roadmap';
import { SaveViewDialog } from '../../components/SaveViewDialog';
import { ShareViewDialog } from '../../components/ShareViewDialog';
import { SprintsTab } from '../../components/SprintsTab';
import { TableTab } from '../../components/TableTab';
import { useProjectsTable } from '../../hooks/useProjectsTable';
import {
  PLANNING_TABS,
  planningTab,
  projectTones,
  selectedKeys,
  type PlanningTab,
} from '../../lib/projects';
import { reorder, typedRows } from '../../lib/table';
import * as S from './style';

type Search = { p?: string; tab?: string; view?: string; m?: string };
const TOOLS: Partial<Record<PlanningTab, string[]>> = {
  table: ['get_planning_table', 'save_planning_view', 'share_planning_view'],
  canvas: ['get_milestone_waves', 'plan_tickets', 'link_tickets'],
};

/** /planning (RAD-187): roadmap, projects table, milestones and sprints of every project you
 * can see, or of the ones you pick. Projects, tab and saved table live in the URL
 * (`?p=RAD,VG&tab=sprints`), so a link opens the same view. */
export function PlanningView() {
  const { t } = useTranslation();
  const search = useSearch({ strict: false }) as Search;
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
    enabled: available.length > 0 && tab !== 'table',
  });
  const table = useProjectsTable(selected, search.view, available.length > 0 && tab === 'table');
  const [dialog, setDialog] = useState<'save' | 'saveToShare' | 'rename' | 'share' | null>(null);
  const go = (next: Search) =>
    void navigate({ to: '/planning', search: { p: search.p, tab: search.tab, ...next } });
  const openView = (view: string | undefined) => go({ tab: 'table', view });

  if (isPending) return <PageSpinner />;
  if (!projects?.length) return <EmptyState plant="seed" title={t('nav.firstProject')} />;
  const tones = projectTones(available);
  // An open saved view has its own projects: the chips show them, and change them.
  const view = tab === 'table' ? table.view : undefined;
  const chosen = view?.projects ?? selected;
  const whole = chosen.length === 0 || (view && chosen.length === available.length);
  const names = !whole
    ? projects
        .filter((p) => chosen.includes(p.key))
        .map((p) => p.name)
        .join(', ')
    : t('planning.allProjects');

  return (
    <S.Page>
      <PageTitle
        title={t('nav.planning')}
        subtitle={t('planning.subtitle', { projects: names })}
        actions={
          <S.Actions>
            <ViaMcp tools={TOOLS[tab] ?? ['get_planning']} />
            {!view && (
              <Button
                onClick={() => {
                  openView(undefined);
                  setDialog('save');
                }}
              >
                {t('planning.save.title')}
              </Button>
            )}
            <Button
              variant="primary"
              data-tour="planning.share"
              onClick={() => {
                // Sharing needs a name: without a view open, it is saved first.
                if (!view) openView(undefined);
                setDialog(view ? 'share' : 'saveToShare');
              }}
            >
              <Share2 aria-hidden />
              {t('planning.share.button')}
            </Button>
          </S.Actions>
        }
      />
      {table.canEdit && (
        <ProjectPicker
          projects={projects}
          selected={whole ? [] : chosen}
          tones={tones}
          onChange={(p) =>
            view
              ? table.change({ projects: reorder(chosen, p ? p.split(',') : available) })
              : go({ p, view: search.view })
          }
        />
      )}
      <Tabs<PlanningTab>
        label={t('planning.tabs')}
        tour="planning.tab"
        value={tab}
        onChange={(id) => go({ tab: id === PLANNING_TABS[0] ? undefined : id })}
        tabs={PLANNING_TABS.map((id) => ({ id, label: t(`planning.tab.${id}`) }))}
      />
      {tab === 'table' ? (
        <TableTab
          table={table}
          tones={tones}
          onOpen={openView}
          onRename={() => setDialog('rename')}
          onCopy={() => setDialog('save')}
        />
      ) : plan.isPending ? (
        <PageSpinner />
      ) : !plan.data ? (
        <LoadFailed
          error={plan.error}
          notFound={t('planning.noMilestones')}
          onRetry={() => void plan.refetch()}
        />
      ) : tab === 'canvas' ? (
        <CanvasTab
          milestones={plan.data.milestones}
          chosen={search.m}
          onChoose={(m) => go({ m })}
        />
      ) : tab === 'sprints' ? (
        <SprintsTab sprints={plan.data.sprints} tones={tones} />
      ) : tab === 'milestones' ? (
        <MilestonesTab milestones={plan.data.milestones} tones={tones} />
      ) : (
        <Roadmap milestones={plan.data.milestones} tones={tones} today={isoPlus(0)} />
      )}
      {dialog === 'share' && view && (
        <ShareViewDialog view={view} onClose={() => setDialog(null)} />
      )}
      {dialog && dialog !== 'share' && (
        <SaveViewDialog
          sharing={dialog === 'saveToShare'}
          view={dialog === 'rename' ? view : undefined}
          table={{
            projects: whole ? available : chosen,
            columns: table.columns,
            states: table.states,
            rows: typedRows(view),
          }}
          onSaved={(saved) => {
            setDialog(dialog === 'saveToShare' ? 'share' : null);
            openView(saved.id);
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </S.Page>
  );
}
