import { useTranslation } from 'react-i18next';
import { Modal } from '../../../../../../components/ui/Modal';
import { PageSearch } from '../../../../../folio/components/PageSearch';

type Props = { error: string | null; onPick: (node: string) => void; onClose: () => void };

/** A page of Docs that already says the plan. */
export function PickPage({ error, onPick, onClose }: Props) {
  const { t } = useTranslation();
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('milestones.plan.usePage')}
      width={520}
    >
      <PageSearch
        label={t('milestones.plan.pageLabel')}
        hint={t('milestones.plan.pageHint')}
        error={error}
        onPick={onPick}
      />
    </Modal>
  );
}
