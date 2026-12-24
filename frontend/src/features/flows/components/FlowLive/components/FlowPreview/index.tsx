import { useQuery } from '@tanstack/react-query';
import { Copy, Pencil, Play, Ticket } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, ButtonLink } from '../../../../../../components/ui/Button';
import { EmptyState } from '../../../../../../components/ui/EmptyState';
import { PageTitle } from '../../../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../../../components/ui/Spinner';
import type { Agent } from '../../../../../../services/api/agents';
import { fetchFlow, fetchFlowVersion, flowKeys } from '../../../../../../services/api/flows';
import type { Skill } from '../../../../../../services/api/skills';
import { fetchTicket, ticketKeys } from '../../../../../../services/api/tickets';
import { placed } from '../../../../lib/layout';
import { FlowBoard, type Selection } from '../../../FlowBoard';
import { UseFlow } from '../../../UseFlow';
import * as S from '../../style';

const nothing = () => undefined;

type Props = {
  slug: string;
  project: string;
  ticket: string;
  agents: Agent[];
  skills: Skill[];
  back: React.ReactNode;
  map?: string;
  onCopy: () => void;
};

/** The steps a ticket would take, before it starts (RAD-199): look at them, change who does
 * one for this ticket alone, and start. */
export function FlowPreview(props: Props) {
  const { slug, project, ticket, agents, skills, back, map, onCopy } = props;
  const { t } = useTranslation();
  const [selection, setSelection] = useState<Selection>(null);
  const [starting, setStarting] = useState(false);
  const found = useQuery({
    queryKey: flowKeys.detail(slug, project),
    queryFn: () => fetchFlow(slug, project),
    retry: false,
  });
  const flow = found.data;
  const at = flow?.project ?? undefined;
  const number = flow?.published_version ?? 0;
  const version = useQuery({
    queryKey: flowKeys.version(slug, at, number),
    queryFn: () => fetchFlowVersion(slug, at, number),
    enabled: number > 0,
  });
  const about = useQuery({
    queryKey: ticketKeys.detail(ticket),
    queryFn: () => fetchTicket(ticket),
    retry: false,
  });
  const definition = useMemo(() => version.data && placed(version.data), [version.data]);
  if (found.isPending || (number > 0 && version.isPending)) return <PageSpinner />;
  const copy = (
    <Button onClick={onCopy}>
      <Copy aria-hidden />
      {t('flows.prompt.button')}
    </Button>
  );
  if (!flow || !definition)
    return (
      <EmptyState
        title={t('flows.live.none', { ticket })}
        text={t('flows.live.noneHelp')}
        action={copy}
      />
    );
  return (
    <S.Page>
      {back}
      <PageTitle
        title={`${flow.name} · ${ticket}`}
        subtitle={
          <S.State>
            <span>{t('flows.live.notYet', { count: definition.stages.length })}</span>
            <span>{about.data?.title}</span>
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
            {copy}
            <Button variant="primary" onClick={() => setStarting(true)}>
              <Play aria-hidden />
              {t('flows.live.start')}
            </Button>
          </S.Actions>
        }
      />
      <S.Frame>
        <S.Board>
          <FlowBoard
            definition={definition}
            agents={agents}
            skills={skills}
            problems={[]}
            selection={selection}
            readOnly
            onSelect={setSelection}
            onChange={nothing}
            onConnect={nothing}
            onExtend={nothing}
            onDropBlock={nothing}
            onRemove={nothing}
          />
        </S.Board>
      </S.Frame>
      {starting && (
        <UseFlow
          flow={flow}
          project={project}
          ticket={ticket}
          map={map}
          onClose={() => setStarting(false)}
        />
      )}
    </S.Page>
  );
}
