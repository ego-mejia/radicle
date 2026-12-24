import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Modal } from '../../../../components/ui/Modal';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import {
  planViewKeys,
  publishPlanView,
  sharePlanView,
  unpublishPlanView,
  type PlanView,
} from '../../../../services/api/planningViews';
import { Exports } from './components/Exports';
import { People } from './components/People';
import { PublicLink } from './components/PublicLink';
import * as S from './style';

type Props = { view: PlanView; onClose: () => void };

/** Share a saved table: with people and groups, by a public link, or as a file (RAD-188).
 * Each change saves at once; only its owner makes them, and anyone who sees it can export. */
export function ShareViewDialog({ view, onClose }: Props) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const options = {
    onSuccess: (saved: PlanView) => {
      client.setQueryData(planViewKeys.view(saved.id), saved);
      void client.invalidateQueries({ queryKey: planViewKeys.list });
    },
    onError: (e: unknown) => toast(errorMessage(e), 'error'),
  };
  const share = useMutation({
    mutationFn: (shares: PlanView['shared_with']) => sharePlanView(view.id, shares),
    ...options,
  });
  const link = useMutation({
    mutationFn: (on: boolean) => (on ? publishPlanView(view.id) : unpublishPlanView(view.id)),
    ...options,
  });
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('planning.share.title', { name: view.name })}
      width={560}
      footer={
        <Button variant="primary" onClick={onClose}>
          {t('planning.share.done')}
        </Button>
      }
    >
      {view.mine ? (
        <>
          <People view={view} busy={share.isPending} onChange={share.mutate} />
          <PublicLink link={view.public_link} busy={link.isPending} onChange={link.mutate} />
        </>
      ) : (
        <S.Text>{t('planning.share.onlyOwner', { name: view.owner.display_name })}</S.Text>
      )}
      <Exports view={view} />
      <S.Note>
        <ShieldCheck aria-hidden size={16} />
        {t('planning.share.note')}
      </S.Note>
    </Modal>
  );
}
