import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import { applyCleanup, type Cleanup, discardCleanup } from '../../../../services/api/folioCleanups';
import { CleanupChanges } from '../../../folio/components/CleanupChanges';
import { Decide } from '../Decide';
import * as S from '../FlowStepReview/style';

/** A plan to tidy a space (RAD-195): leave marked what you want and Radicle does it. */
export function CleanupReview({ item }: { item: Cleanup }) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  // What the person can't see they can't decide on, so it starts out.
  const [picked, setPicked] = useState<ReadonlySet<number>>(
    () => new Set(item.changes.flatMap((c, i) => (c.page ? [i] : []))),
  );
  const decide = useMutation({
    mutationFn: (apply: boolean) =>
      apply
        ? applyCleanup(
            item.id,
            [...picked].sort((a, b) => a - b),
          )
        : discardCleanup(item.id),
    onSuccess: (plan, apply) => {
      void queryClient.invalidateQueries({ queryKey: ['folio'] });
      const failed = plan.changes.filter((c) => c.state === 'failed').length;
      const count = plan.changes.filter((c) => c.state === 'applied').length;
      if (!apply) toast(t('approvals.cleanup.discarded'));
      else if (failed) toast(t('approvals.cleanup.some', { count, failed }), 'error');
      else toast(t('approvals.cleanup.applied', { count }));
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const toggle = (i: number) => {
    const next = new Set(picked);
    if (!next.delete(i)) next.add(i);
    setPicked(next);
  };

  return (
    <S.Detail aria-label={t('approvals.detail')}>
      <S.Head>
        <div>
          <small>{t('approvals.kind.cleanup')}</small>
          <h2>
            {t('approvals.cleanup.title', { count: item.changes.length, space: item.space_name })}
          </h2>
          <p>{t('approvals.cleanup.hint', { count: item.pages })}</p>
        </div>
        <Decide
          canDecide
          pending={decide.isPending}
          onApprove={() => picked.size > 0 && decide.mutate(true)}
          onReject={() => decide.mutate(false)}
          approve={t('approvals.cleanup.apply', { count: picked.size })}
          reject={t('approvals.cleanup.discard')}
        />
      </S.Head>
      {item.summary && <S.Body>{item.summary}</S.Body>}
      <CleanupChanges plan={item} picked={picked} onToggle={toggle} />
      <S.Muted>{t('approvals.cleanup.undoable')}</S.Muted>
    </S.Detail>
  );
}
