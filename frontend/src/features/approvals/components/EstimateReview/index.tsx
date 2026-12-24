import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import { formatMinutes } from '../../../../lib/duration';
import {
  decideEstimate,
  estimateKeys,
  type EstimateProposal,
} from '../../../../services/api/estimates';
import { ticketKeys } from '../../../../services/api/tickets';
import { SummaryCards } from '../../../reports/components/ReportChart/components/SummaryCards';
import { Decide } from '../Decide';
import * as S from '../FlowStepReview/style';

/** A new estimate for a ticket (RAD-190): why, the change, and its minutes with agents. */
export function EstimateReview({ item }: { item: EstimateProposal }) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const decide = useMutation({
    mutationFn: (approve: boolean) => decideEstimate(item.ticket, approve),
    onSuccess: (_, approve) => {
      void queryClient.invalidateQueries({ queryKey: estimateKeys.proposals });
      void queryClient.invalidateQueries({ queryKey: ticketKeys.all });
      toast(
        approve
          ? t('approvals.estimate.changed', { ticket: item.ticket, hours: item.to_hours })
          : t('approvals.done.rejected'),
      );
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const from = item.from_hours === null ? '—' : `${item.from_hours} h`;

  return (
    <S.Detail aria-label={t('approvals.detail')}>
      <S.Head>
        <div>
          <small>{t('approvals.kind.estimate')}</small>
          <h2>{t('approvals.estimate.title', { ticket: item.ticket, hours: item.to_hours })}</h2>
          <p>{item.title}</p>
        </div>
        <Decide
          canDecide
          pending={decide.isPending}
          onApprove={() => decide.mutate(true)}
          onReject={() => decide.mutate(false)}
          approve={t('approvals.estimate.approve', { hours: item.to_hours })}
          reject={
            item.from_hours === null
              ? t('approvals.reject')
              : t('approvals.estimate.keep', { hours: item.from_hours })
          }
        />
      </S.Head>
      <S.Body>{item.reason}</S.Body>
      <SummaryCards
        cards={[
          { label: t('approvals.estimate.byHand'), value: `${from} → ${item.to_hours} h` },
          { label: t('approvals.estimate.likely'), value: formatMinutes(item.agent_minutes) },
          {
            label: t('approvals.estimate.most'),
            value: t('approvals.estimate.upTo', { time: formatMinutes(item.agent_minutes_max) }),
          },
        ]}
      />
      <Link to="/t/$key" params={{ key: item.ticket }}>
        {t('approvals.flow.open', { ticket: item.ticket })}
      </Link>
      {item.proposed_by && (
        <Link to="/agents/$handle" params={{ handle: item.proposed_by }} search={{ tab: 'work' }}>
          {t('approvals.estimate.report')}
        </Link>
      )}
    </S.Detail>
  );
}
