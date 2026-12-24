import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Field, FormError } from '../../../../components/ui/Field';
import { Input, Select } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import { copyFlow, flowKeys, type Flow } from '../../../../services/api/flows';
import type { CopyTarget } from '../../hooks/useCopyTargets';
import * as S from './style';

type Props = {
  flow: Flow;
  project?: string;
  targets: CopyTarget[];
  /** Saves it for everyone at first, instead of next to the original. */
  template: boolean;
  onClose: () => void;
};

/** Saves a flow's steps, with their agents and skills, as a template or as another flow. */
export function CopyFlow({ flow, project, targets, template, onClose }: Props) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const [name, setName] = useState(
    template ? flow.name : t('flows.copy.name', { name: flow.name }).slice(0, 120),
  );
  const first = targets.find((x) => x.to === (template ? null : (project ?? null))) ?? targets[0];
  const [to, setTo] = useState(first?.to ?? '');
  const target = targets.find((x) => (x.to ?? '') === to);
  const publish = Boolean(target?.publish && flow.published_version);
  const copy = useMutation({
    mutationFn: () => copyFlow(flow.slug, project, { name: name.trim(), to: target!.to, publish }),
    onSuccess: (made) => {
      const at = target!.to ?? undefined;
      client.setQueryData(flowKeys.detail(made.slug, at), made);
      void client.invalidateQueries({ queryKey: [...flowKeys.all, 'list'] });
      void navigate({ to: '/flows/$slug', params: { slug: made.slug }, search: { project: at } });
      toast(t(target!.to ? 'flows.copy.done' : 'flows.copy.doneTemplate', { name: made.name }));
      onClose();
    },
  });
  const form = 'copy-flow';
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t(template ? 'flows.copy.asTemplate' : 'flows.copy.title', { name: flow.name })}
      width={460}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            type="submit"
            form={form}
            variant="primary"
            disabled={!name.trim() || !target || copy.isPending}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <S.Form
        id={form}
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim() && target) copy.mutate();
        }}
      >
        <Field label={t('flows.new.name')}>
          <Input autoFocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field
          label={t('flows.copy.where')}
          hint={t(publish ? 'flows.copy.ready' : 'flows.copy.draft')}
        >
          <Select value={to} onChange={(e) => setTo(e.target.value)}>
            {targets.map((x) => (
              <option key={x.to ?? ''} value={x.to ?? ''}>
                {x.label}
              </option>
            ))}
          </Select>
        </Field>
        <p>{t('flows.copy.help')}</p>
      </S.Form>
      <FormError>{copy.error && errorMessage(copy.error)}</FormError>
    </Modal>
  );
}
