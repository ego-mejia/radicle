import { useQuery } from '@tanstack/react-query';
import { Workflow } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { ButtonLink } from '../../../../components/ui/Button';
import { projectOf } from '../../../../lib/format';
import { fetchFlowRuns, flowRunKeys } from '../../../../services/api/flowRuns';
import { STEP_TONE } from '../../../flows/lib/progress';
import { Section, SectionParts as S } from '../Section';
import * as F from './style';

/** The ticket's latest flow run, read only (RAD-114): each stage, who has it and where it
 * waits. Your Claude moves it over MCP; people decide in To approve or on its canvas, which
 * this opens. Hidden without runs. */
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
        <ButtonLink
          size="sm"
          variant="ghost"
          to="/flows/$slug"
          params={{ slug: run.flow }}
          search={{ project: projectOf(run.ticket), ticket: run.ticket }}
        >
          <Workflow aria-hidden />
          {t('ticket.flowRun.live')}
        </ButtonLink>
      </F.Summary>
      <F.Steps aria-label={t('ticket.flowRun.steps')}>
        {run.steps.map((step) => (
          <li key={step.number}>
            <S.Row>
              <F.Number>{step.number}</F.Number>
              <span className="title">{step.stage_name}</span>
              <Badge tone={STEP_TONE[step.status] ?? 'neutral'}>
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
