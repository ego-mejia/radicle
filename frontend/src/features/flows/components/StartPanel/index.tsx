import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { Spinner } from '../../../../components/ui/Spinner';
import type { FlowDetail } from '../../../../services/api/flows';
import { fetchFlowTrigger, flowTriggerKeys } from '../../../../services/api/flowTriggers';
import * as S from '../Inspector/style';
import { TriggerForm } from './components/TriggerForm';

type Props = { flow: FlowDetail; project?: string; canSet: boolean };

/** What starts the flow in a project (RAD-197): a person, a time or something on GitHub.
 * Radicle only leaves the ticket ready; the person's own Claude takes it. */
export function StartPanel({ flow, project, canSet }: Props) {
  const { t } = useTranslation();
  const trigger = useQuery({
    queryKey: flowTriggerKeys.trigger(flow.slug, project ?? ''),
    queryFn: () => fetchFlowTrigger(flow.slug, project!),
    enabled: Boolean(project),
  });
  return (
    <>
      <S.Title>{t('flows.start.title')}</S.Title>
      {!project ? (
        <S.Muted>{t('flows.start.noProject')}</S.Muted>
      ) : trigger.error ? (
        <LoadFailed
          error={trigger.error}
          notFound={t('flows.notFound', { slug: flow.slug })}
          onRetry={() => void trigger.refetch()}
        />
      ) : !trigger.data ? (
        <Spinner />
      ) : (
        <TriggerForm
          // What your Claude set over MCP starts the form over; a run it left does not.
          key={JSON.stringify([trigger.data.kind, trigger.data.at, trigger.data.repo])}
          flow={flow}
          project={project}
          trigger={trigger.data}
          canSet={canSet}
        />
      )}
      <S.Muted>{t('flows.start.help')}</S.Muted>
    </>
  );
}
