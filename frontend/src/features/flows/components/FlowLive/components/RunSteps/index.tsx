import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../../../components/ui/Badge';
import { formatMinutes } from '../../../../../../lib/duration';
import { formatCount, relativeTime } from '../../../../../../lib/format';
import type { FlowStep } from '../../../../../../services/api/flowRuns';
import { STEP_TONE } from '../../../../lib/progress';
import * as S from './style';

type Props = { steps: FlowStep[]; selected: string | null; onSelect: (stage: string) => void };

/** What each step delivered, the newest first, with what people said about it. */
export function RunSteps({ steps, selected, onSelect }: Props) {
  const { t } = useTranslation();
  return (
    <S.List aria-label={t('ticket.flowRun.steps')}>
      {[...steps].reverse().map((step) => {
        const asked = step.questions.at(-1);
        const when = step.finished_at ?? step.started_at;
        return (
          <li key={step.number}>
            <S.Step
              type="button"
              aria-pressed={step.stage === selected}
              onClick={() => onSelect(step.stage)}
            >
              <b>{step.stage_name}</b>
              <Badge tone={STEP_TONE[step.status] ?? 'neutral'}>
                {step.status === 'done' && <Check aria-hidden />}
                {t(`ticket.flowRun.step.${step.status}`)}
              </Badge>
              <small>
                {[
                  step.assignee ? `@${step.assignee}` : t('ticket.flowRun.nobody'),
                  step.outcome,
                  step.minutes !== null && formatMinutes(step.minutes),
                  step.tokens !== null &&
                    t('flows.live.tokens', { tokens: formatCount(step.tokens) }),
                  when && relativeTime(when),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
              {step.notice && <small>{step.notice}</small>}
              {step.summary && <p>{step.summary}</p>}
              {asked && <p>{t('flows.live.asked', { question: asked.question })}</p>}
              {asked?.answer && (
                <small>
                  @{asked.answered_by}: {asked.answer}
                </small>
              )}
              {step.decision_note && (
                <small>
                  @{step.decided_by}: {step.decision_note}
                </small>
              )}
            </S.Step>
          </li>
        );
      })}
    </S.List>
  );
}
