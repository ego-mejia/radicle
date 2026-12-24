import { FileText, PencilLine } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../../../components/ui/Button';
import { EmptyState } from '../../../../../../components/ui/EmptyState';
import type { MilestonePlan } from '../../../../../../services/api/milestonePlans';
import * as S from './style';

type Props = {
  plan: MilestonePlan;
  /** The box to ask your Claude for it. */
  ask: ReactNode;
  busy: boolean;
  onStart: () => void;
  onPick: () => void;
};

/** What a plan is and the ways to have one. */
export function NoPlan({ plan, ask, busy, onStart, onPick }: Props) {
  const { t } = useTranslation();
  const name = plan.milestone;
  if (plan.state === 'hidden')
    return (
      <EmptyState
        title={t('milestones.plan.hiddenTitle')}
        text={t('milestones.plan.hiddenText', { name })}
      />
    );
  return (
    <EmptyState
      title={t('milestones.plan.emptyTitle', { name })}
      text={t(plan.can_write ? 'milestones.plan.emptyText' : 'milestones.plan.cantWrite', {
        project: plan.project,
      })}
      action={
        plan.can_write && (
          <S.Ways>
            {ask}
            <S.Row>
              <Button onClick={onStart} disabled={busy}>
                <PencilLine aria-hidden />
                {t('milestones.plan.start')}
              </Button>
              <Button onClick={onPick}>
                <FileText aria-hidden />
                {t('milestones.plan.usePage')}
              </Button>
            </S.Row>
          </S.Ways>
        )
      }
    />
  );
}
