import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import type { Tone } from '../../../../components/ui/Badge/style';
import { fetchFlowRuns, flowRunKeys } from '../../../../services/api/flowRuns';
import { Section, SectionParts as S } from '../Section';
import * as F from './style';

const TONE: Record<string, Tone> = {
  running: 'accent',
  asking: 'warning',
  review: 'warning',
  approval: 'warning',
  returned: 'danger',
};

/** The ticket's latest flow run, read only (RAD-114): each stage, who has it and where it
 * waits. Your Claude moves it over MCP; people decide in To approve. Hidden without runs. */
export function FlowRunPanel({ ticketKey }: { ticketKey: string }) {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: flowRunKeys.ticket(ticketKey),
    queryFn: () => fetchFlowRuns(ticketKey),
    retry: false,
  });
  const run = data?.[0];
  if (!run) return null;
  return (
    <Section title={t('ticket.flowRun.title')}>
      <F.Summary>
        {t('ticket.flowRun.summary', { flow: run.flow_name, version: run.version })}
        <Badge tone={run.status === 'active' ? 'accent' : 'neutral'}>
          {t(`ticket.flowRun.run.${run.status}`)}
        </Badge>
      </F.Summary>
      <F.Steps aria-label={t('ticket.flowRun.steps')}>
        {run.steps.map((step) => (
          <li key={step.number}>
            <S.Row>
              <F.Number>{step.number}</F.Number>
              <span className="title">{step.stage_name}</span>
              <Badge tone={TONE[step.status] ?? 'neutral'}>
                {t(`ticket.flowRun.step.${step.status}`)}
              </Badge>
              <F.Meta>
                {step.assignee ? `@${step.assignee}` : t('ticket.flowRun.nobody')}
                {step.outcome ? ` · ${step.outcome}` : ''}
              </F.Meta>
            </S.Row>
            {step.notice && <S.Muted>{step.notice}</S.Muted>}
          </li>
        ))}
      </F.Steps>
    </Section>
  );
}
