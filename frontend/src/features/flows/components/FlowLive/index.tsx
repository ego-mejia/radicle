import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronLeft, Copy, Pencil, Ticket } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button, ButtonLink } from '../../../../components/ui/Button';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { formatCount, projectOf } from '../../../../lib/format';
import { agentKeys, fetchAgents } from '../../../../services/api/agents';
import {
  fetchFlowApprovals,
  fetchFlowRun,
  fetchFlowRuns,
  flowRunKeys,
} from '../../../../services/api/flowRuns';
import { fetchSkills, skillKeys } from '../../../../services/api/skills';
import { formatMinutes } from '../../../../lib/duration';
import { FlowStepReview } from '../../../approvals/components/FlowStepReview';
import { causeText } from '../../lib/causes';
import { placed } from '../../lib/layout';
import { progressOf } from '../../lib/progress';
import { FlowBoard, type Selection } from '../FlowBoard';
import { FlowPrompt } from '../FlowPrompt';
import { FlowPreview } from './components/FlowPreview';
import { RunSteps } from './components/RunSteps';
import * as S from './style';

/** How soon a step your Claude finished turns green here. */
const EVERY = 3000;
const nothing = () => undefined;

type Props = {
  slug: string;
  ticket: string;
  /** One of its runs; without it, the last one. */
  run?: string;
  /** The milestone whose canvas it was opened from, to go back there. */
  map?: string;
};

/** A ticket going through a flow (RAD-201): each step turns green as your Claude finishes it
 * over MCP, and what waits for you is decided right here. */
export function FlowLive({ slug, ticket, run: chosen, map }: Props) {
  const { t } = useTranslation();
  const [selection, setSelection] = useState<Selection>(null);
  const [copying, setCopying] = useState(false);
  const project = projectOf(ticket);
  const runs = useQuery({
    queryKey: flowRunKeys.ticket(ticket),
    queryFn: () => fetchFlowRuns(ticket),
    // Until your Claude starts it, and in case it starts again.
    refetchInterval: (query) =>
      !query.state.data || query.state.data.some((r) => r.flow === slug && r.status === 'active')
        ? false
        : EVERY,
  });
  const last = runs.data?.find((r) => (chosen ? r.id === chosen : r.flow === slug));
  const detail = useQuery({
    queryKey: flowRunKeys.detail(ticket, last?.id ?? ''),
    queryFn: () => fetchFlowRun(last!.id),
    enabled: Boolean(last),
    refetchInterval: (query) => (query.state.data?.status === 'active' ? EVERY : false),
  });
  const run = detail.data;
  const live = run?.status === 'active';
  const waiting = useQuery({
    queryKey: flowRunKeys.approvals,
    queryFn: fetchFlowApprovals,
    enabled: live,
    refetchInterval: live ? EVERY : false,
  });
  const agents = useQuery({ queryKey: agentKeys.all, queryFn: fetchAgents });
  const skills = useQuery({ queryKey: skillKeys.all, queryFn: fetchSkills });
  const progress = useMemo(() => run && progressOf(run), [run]);
  const definition = useMemo(() => run && placed(run.definition), [run]);

  if (runs.isPending || (last && detail.isPending)) return <PageSpinner />;
  if (!runs.data || (last && !run))
    return (
      <LoadFailed
        error={runs.error ?? detail.error}
        notFound={t('flows.live.notFound', { ticket })}
        onRetry={() => void (runs.data ? detail : runs).refetch()}
      />
    );
  const prompt = copying && (
    <FlowPrompt
      flow={{ slug, name: run?.flow_name ?? slug }}
      project={project}
      ticket={ticket}
      onClose={() => setCopying(false)}
    />
  );
  const back = map && (
    <S.Back>
      <Link to="/planning" search={{ tab: 'canvas', m: `${project}/${map}` }}>
        <ChevronLeft aria-hidden />
        {t('flows.live.map', { name: map })}
      </Link>
    </S.Back>
  );
  if (!run || !definition || !progress)
    return (
      <>
        <FlowPreview
          slug={slug}
          project={project}
          ticket={ticket}
          agents={agents.data ?? []}
          skills={skills.data ?? []}
          back={back}
          map={map}
          onCopy={() => setCopying(true)}
        />
        {prompt}
      </>
    );
  const manual = run.trigger.kind === 'manual' && run.started_by;
  const about = [
    causeText(t, run.trigger) + (manual ? ` · @${manual}` : ''),
    run.minutes !== null && t('flows.live.time', { time: formatMinutes(run.minutes) }),
    run.tokens !== null && t('flows.live.tokens', { tokens: formatCount(run.tokens) }),
  ].filter(Boolean);
  const yours = live && waiting.data?.find((w) => w.ticket === ticket && w.flow === slug);
  const done = Object.values(progress.looks).filter((look) => look === 'done').length;
  return (
    <S.Page>
      {back}
      <PageTitle
        title={`${run.flow_name} · ${ticket}`}
        subtitle={
          <S.State>
            <Badge tone={live ? 'accent' : 'neutral'}>
              {t(`ticket.flowRun.run.${run.status}`)}
            </Badge>
            <span role="status">
              {t('flows.live.progress', { done, count: definition.stages.length })}
            </span>
            <span>{about.join(' · ')}</span>
            <span>{run.title}</span>
          </S.State>
        }
        actions={
          <S.Actions>
            <ButtonLink to="/flows/$slug" params={{ slug }} search={{ project }}>
              <Pencil aria-hidden />
              {t('flows.live.edit')}
            </ButtonLink>
            <ButtonLink to="/t/$key" params={{ key: ticket }}>
              <Ticket aria-hidden />
              {t('flows.live.ticket')}
            </ButtonLink>
            {live && (
              <Button variant="primary" onClick={() => setCopying(true)}>
                <Copy aria-hidden />
                {t('flows.prompt.button')}
              </Button>
            )}
          </S.Actions>
        }
      />
      <S.Frame>
        <S.Board>
          <FlowBoard
            definition={definition}
            agents={agents.data ?? []}
            skills={skills.data ?? []}
            problems={[]}
            selection={selection}
            progress={progress}
            cause={run.trigger}
            readOnly
            onSelect={setSelection}
            onChange={nothing}
            onConnect={nothing}
            onExtend={nothing}
            onDropBlock={nothing}
            onRemove={nothing}
          />
        </S.Board>
        <S.Side aria-label={t('flows.live.side')}>
          {yours && (
            <S.Yours>
              <FlowStepReview key={`${yours.step.number}`} item={yours} />
            </S.Yours>
          )}
          <S.Delivered>
            <S.Title>{t('flows.live.steps')}</S.Title>
            {live && <S.Muted>{t('flows.live.help')}</S.Muted>}
            <RunSteps
              steps={run.steps}
              selected={selection && 'stage' in selection ? selection.stage : null}
              onSelect={(stage) => setSelection({ stage })}
            />
          </S.Delivered>
        </S.Side>
      </S.Frame>
      {prompt}
    </S.Page>
  );
}
