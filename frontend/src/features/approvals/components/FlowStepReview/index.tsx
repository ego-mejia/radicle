import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Send } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Textarea } from '../../../../components/ui/Input';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import {
  answerFlowQuestion,
  decideFlowStep,
  flowRunKeys,
  type FlowApproval,
} from '../../../../services/api/flowRuns';
import { Decide } from '../Decide';
import * as S from './style';

/** A flow stage that waits for you (RAD-114): approve what an agent delivered or send it
 * back with a note, or answer the agent's question so it goes on. */
export function FlowStepReview({ item }: { item: FlowApproval }) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const { step } = item;
  const asking = step.status === 'asking';
  const done = (message: string) => {
    void queryClient.invalidateQueries({ queryKey: flowRunKeys.approvals });
    void queryClient.invalidateQueries({ queryKey: flowRunKeys.ticket(item.ticket) });
    toast(message);
  };
  const decide = useMutation({
    mutationFn: (approve: boolean) => decideFlowStep(item.ticket, approve, text),
    onSuccess: (_, approve) => done(t(`approvals.done.${approve ? 'approved' : 'rejected'}`)),
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const answer = useMutation({
    mutationFn: () => answerFlowQuestion(item.ticket, text),
    onSuccess: () => done(t('approvals.flow.answered')),
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  return (
    <S.Detail aria-label={t('approvals.detail')}>
      <S.Head>
        <div>
          <small>{t(`approvals.flow.waits.${step.status}`)}</small>
          <h2>{t('approvals.flow.title', { stage: step.stage_name, ticket: item.ticket })}</h2>
          <p>
            {item.title} · {item.flow_name}
            {step.assignee ? ` · @${step.assignee}` : ''}
          </p>
        </div>
        {!asking && (
          <Decide
            canDecide
            pending={decide.isPending}
            onApprove={() => decide.mutate(true)}
            onReject={() => decide.mutate(false)}
          />
        )}
      </S.Head>
      <h3>{asking ? t('approvals.flow.question') : t('approvals.flow.delivered')}</h3>
      <S.Body>{asking ? item.question : step.summary || t('approvals.noNote')}</S.Body>
      {step.outcome && <S.Muted>{t('approvals.flow.outcome', { outcome: step.outcome })}</S.Muted>}
      <Textarea
        aria-label={asking ? t('approvals.flow.answer') : t('approvals.flow.note')}
        placeholder={asking ? t('approvals.flow.answer') : t('approvals.flow.note')}
        value={text}
        rows={3}
        onChange={(e) => setText(e.target.value)}
      />
      {asking && (
        <Button
          variant="primary"
          disabled={!text.trim() || answer.isPending}
          onClick={() => answer.mutate()}
        >
          <Send aria-hidden />
          {t('approvals.flow.send')}
        </Button>
      )}
      <Link to="/t/$key" params={{ key: item.ticket }}>
        {t('approvals.flow.open', { ticket: item.ticket })}
      </Link>
    </S.Detail>
  );
}
