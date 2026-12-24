import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { ListPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { Select } from '../../../../components/ui/Input';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import { can } from '../../../../lib/permissions';
import {
  fetchMilestoneWaves,
  waveKeys,
  type PlannedTicket,
  type WaveLink,
} from '../../../../services/api/milestoneWaves';
import { fetchProject, projectKeys } from '../../../../services/api/projects';
import { addLink, fetchTicket, patchTicket, removeLink } from '../../../../services/api/tickets';
import { useMoveWave } from '../../../milestones/hooks/useMoveWave';
import { useSolver } from '../../hooks/useSolver';
import { PlanTickets } from '../PlanTickets';
import { TicketMap } from '../TicketMap';
import { Solver } from './components/Solver';
import { TicketList } from './components/TicketList';
import * as S from './style';

/** What a Claude changes over MCP shows up here within a few seconds. */
const EVERY = 5000;

type Scope = { project_key: string; name: string; state: string };
const scopeId = (m: Pick<Scope, 'project_key' | 'name'>) => `${m.project_key}/${m.name}`;

type Props = {
  milestones: Scope[];
  /** `RAD/v0.2.0`; without it, the first one with work left. */
  chosen?: string;
  onChoose: (id: string) => void;
};

/** The canvas of Planning (RAD-199): the tickets of a milestone as a map. */
export function CanvasTab({ milestones, chosen, onChoose }: Props) {
  const { t } = useTranslation();
  const scope =
    milestones.find((m) => scopeId(m) === chosen) ??
    milestones.find((m) => m.state !== 'done') ??
    milestones[0];
  if (!scope)
    return (
      <EmptyState
        plant="seed"
        title={t('planning.noMilestones')}
        text={t('planning.noMilestonesText')}
      />
    );
  const picker = (
    <Select
      aria-label={t('planning.milestone')}
      value={scopeId(scope)}
      onChange={(e) => onChoose(e.target.value)}
    >
      {milestones.map((m) => (
        <option key={scopeId(m)} value={scopeId(m)}>
          {m.project_key} · {m.name}
        </option>
      ))}
    </Select>
  );
  return <Map key={scopeId(scope)} project={scope.project_key} name={scope.name} picker={picker} />;
}

type MapProps = { project: string; name: string; picker: React.ReactNode };

function Map({ project: key, name, picker }: MapProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const [planning, setPlanning] = useState(false);
  const plan = useQuery({
    queryKey: [...waveKeys.milestone(key, name), i18n.language],
    queryFn: () => fetchMilestoneWaves(key, name, i18n.language),
    refetchInterval: (query) => (query.state.data ? EVERY : false),
  });
  const project = useQuery({
    queryKey: projectKeys.detail(key),
    queryFn: () => fetchProject(key),
  });
  const solver = useSolver(key, project.data?.role ?? undefined);
  const move = useMoveWave();
  const settled = {
    onError: (e: unknown) => toast(errorMessage(e), 'error'),
    onSettled: () => client.invalidateQueries({ queryKey: ['tickets'] }),
  };
  const add = useMutation({
    mutationFn: async ({ ticket, wave }: { ticket: string; wave: number | null }) =>
      patchTicket(ticket, (await fetchTicket(ticket)).version, { milestone: name, wave }),
    onSuccess: (_, { ticket }) => toast(t('planning.canvas.added', { key: ticket })),
    ...settled,
  });
  const link = useMutation({
    mutationFn: ({ source, target }: Pick<WaveLink, 'source' | 'target'>) =>
      addLink(source, 'blocks', target),
    onSuccess: (_, { source, target }) => toast(t('planning.canvas.linked', { source, target })),
    ...settled,
  });
  const unlink = useMutation({
    mutationFn: ({ id }: WaveLink) => removeLink(id),
    onSuccess: (_, { source, target }) => toast(t('planning.canvas.unlinked', { source, target })),
    ...settled,
  });

  if (plan.isPending || project.isPending) return <PageSpinner />;
  if (!plan.data || !project.data)
    return (
      <LoadFailed
        error={plan.error ?? project.error}
        notFound={t('milestones.notFound')}
        onRetry={() => void plan.refetch()}
      />
    );
  const edits = can(project.data, 'ticket.edit');
  const creates = can(project.data, 'ticket.create');
  const open = ({ key: ticket, flow }: PlannedTicket) => {
    const slug = flow?.slug ?? solver.flow?.slug;
    // Without a flow to follow there are no steps to see: the ticket itself.
    if (!slug) return void navigate({ to: '/t/$key', params: { key: ticket } });
    void navigate({
      to: '/flows/$slug',
      params: { slug },
      search: { project: key, ticket, map: name },
    });
  };
  const last = Math.max(0, ...plan.data.waves.map((w) => w.wave));
  return (
    <>
      <S.Bar>
        {picker}
        <S.Muted>{t('planning.canvas.help')}</S.Muted>
        {creates && (
          <Button onClick={() => setPlanning(true)}>
            <ListPlus aria-hidden />
            {t('planning.canvas.plan.button')}
          </Button>
        )}
      </S.Bar>
      <S.Space>
        <S.Frame>
          <S.Board>
            {last > 0 ? (
              <TicketMap
                plan={plan.data}
                steps={solver.steps}
                canMove={edits}
                canLink={can(project.data, 'link.manage')}
                onOpen={open}
                onMove={(ticket, wave) => move.mutate({ ticket, wave })}
                onDropTicket={(ticket, wave) => add.mutate({ ticket, wave })}
                onLink={(source, target) => link.mutate({ source, target })}
                onUnlink={(it) => unlink.mutate(it)}
              />
            ) : (
              <EmptyState
                plant="seed"
                title={t('planning.canvas.empty')}
                text={t('planning.canvas.emptyText')}
              />
            )}
          </S.Board>
          <S.Side aria-label={t('planning.canvas.side')}>
            <Solver solver={solver} project={key} />
            {edits && (
              <TicketList project={key} onAdd={(ticket) => add.mutate({ ticket, wave: null })} />
            )}
          </S.Side>
        </S.Frame>
      </S.Space>
      {planning && (
        <PlanTickets
          project={project.data}
          milestone={name}
          last={last}
          onClose={() => setPlanning(false)}
        />
      )}
    </>
  );
}
