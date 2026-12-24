import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { formatMinutes } from '../../../../lib/duration';
import { formatCount, formatDateTime, projectOf, relativeTime } from '../../../../lib/format';
import { fetchFlowRunRows, flowRunKeys, type FlowRunRow } from '../../../../services/api/flowRuns';
import { causeText } from '../../lib/causes';
import { progressOf, STEP_TONE } from '../../lib/progress';
import * as S from './style';

/** How soon a run that moves shows it here. */
const EVERY = 5000;

type Props = { slug: string; project?: string };

/** Every run of the flow (RAD-197): what started it, how far it got and what it took. Each
 * one opens drawn on the board. */
export function FlowRuns({ slug, project }: Props) {
  const { t } = useTranslation();
  const query = useInfiniteQuery({
    queryKey: flowRunKeys.list(slug, project),
    queryFn: ({ pageParam }) => fetchFlowRunRows(slug, project, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    refetchInterval: EVERY,
  });
  if (query.isPending) return <PageSpinner />;
  if (!query.data)
    return (
      <LoadFailed
        error={query.error}
        notFound={t('flows.notFound', { slug })}
        onRetry={() => void query.refetch()}
      />
    );
  const rows = query.data.pages.flatMap((page) => page.items);
  if (!rows.length)
    return <EmptyState plant="pot" title={t('flows.runs.none')} text={t('flows.runs.noneHelp')} />;
  return (
    <S.Wrap>
      <S.Table aria-label={t('flows.tabs.runs')}>
        <thead>
          <tr>
            {(['ticket', 'when', 'cause', 'steps', 'time', 'tokens', 'state'] as const).map((c) => (
              <th key={c} scope="col">
                {t(`flows.runs.${c}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((run) => (
            <Row key={run.id} run={run} />
          ))}
        </tbody>
      </S.Table>
      <S.Muted>{t('flows.runs.help')}</S.Muted>
      {query.hasNextPage && (
        <Button
          size="sm"
          disabled={query.isFetchingNextPage}
          onClick={() => void query.fetchNextPage()}
        >
          {t('flows.runs.more')}
        </Button>
      )}
    </S.Wrap>
  );
}

function Row({ run }: { run: FlowRunRow }) {
  const { t } = useTranslation();
  const { looks } = progressOf(run);
  const done = Object.values(looks).filter((look) => look === 'done').length;
  const now = run.status === 'active' ? run.steps.at(-1)?.status : undefined;
  const cause = causeText(t, run.trigger);
  return (
    <tr>
      <S.Ticket>
        <Link
          to="/flows/$slug"
          params={{ slug: run.flow }}
          search={{ project: projectOf(run.ticket), ticket: run.ticket, run: run.id }}
        >
          <S.Key>{run.ticket}</S.Key>
          <span>{run.title}</span>
        </Link>
      </S.Ticket>
      <td data-label={t('flows.runs.when')}>
        <time dateTime={run.created_at} title={formatDateTime(run.created_at)}>
          {relativeTime(run.created_at)}
        </time>
      </td>
      <td data-label={t('flows.runs.cause')}>
        {run.trigger.kind === 'manual' && run.started_by ? `${cause} · @${run.started_by}` : cause}
      </td>
      <td data-label={t('flows.runs.steps')}>
        <S.Blocks
          role="img"
          aria-label={t('flows.live.progress', { done, count: run.stages.length })}
        >
          {run.stages.map((stage) => (
            <S.Block key={stage.key} title={stage.name} $look={looks[stage.key]} />
          ))}
        </S.Blocks>
      </td>
      <td data-label={t('flows.runs.time')}>
        {run.minutes === null ? '—' : formatMinutes(run.minutes)}
      </td>
      <td data-label={t('flows.runs.tokens')}>
        {run.tokens === null ? '—' : formatCount(run.tokens)}
      </td>
      <S.State>
        <Badge tone={now ? (STEP_TONE[now] ?? 'neutral') : 'neutral'}>
          {now === 'ready'
            ? t('flows.runs.ready')
            : now
              ? t(`ticket.flowRun.step.${now}`)
              : t(`ticket.flowRun.run.${run.status}`)}
        </Badge>
      </S.State>
    </tr>
  );
}
