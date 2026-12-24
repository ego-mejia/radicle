import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Field, FormError } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import {
  changePlanView,
  createPlanView,
  planViewKeys,
  type PlanView,
  type PlanViewCreate,
} from '../../../../services/api/planningViews';

type Props = {
  /** The view to rename; without it, a new one is saved with `table`. */
  view?: PlanView;
  table: Omit<PlanViewCreate, 'name'>;
  /** It is being saved in order to share it. */
  sharing?: boolean;
  onSaved: (view: PlanView) => void;
  onClose: () => void;
};

/** Save the projects table with a name, or give a saved one another name (RAD-188). */
export function SaveViewDialog({ view, table, sharing = false, onSaved, onClose }: Props) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const errorMessage = useErrorMessage();
  const [name, setName] = useState(view?.name ?? '');
  const save = useMutation({
    mutationFn: () =>
      view ? changePlanView(view.id, { name }) : createPlanView({ ...table, name }),
    onSuccess: (saved) => {
      client.setQueryData(planViewKeys.view(saved.id), saved);
      void client.invalidateQueries({ queryKey: planViewKeys.list });
      onSaved(saved);
    },
  });
  const form = 'save-planning-view';
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t(view ? 'planning.table.rename' : 'planning.save.title')}
      width={440}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            type="submit"
            form={form}
            variant="primary"
            disabled={!name.trim() || save.isPending}
          >
            {t(sharing ? 'planning.save.andShare' : 'common.save')}
          </Button>
        </>
      }
    >
      <form
        id={form}
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) save.mutate();
        }}
      >
        <Field
          label={t('planning.save.name')}
          hint={
            view
              ? undefined
              : t('planning.save.hint', { projects: (table.projects ?? []).join(', ') })
          }
        >
          <Input
            autoFocus
            maxLength={120}
            value={name}
            placeholder={t('planning.save.placeholder')}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
      </form>
      <FormError>{save.error && errorMessage(save.error)}</FormError>
    </Modal>
  );
}
