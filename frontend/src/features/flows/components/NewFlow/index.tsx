import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Field, FormError } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import type { Agent } from '../../../../services/api/agents';
import { createFlow, flowKeys, type Flow } from '../../../../services/api/flows';
import { useWords } from '../../hooks/useWords';
import { slugify } from '../../lib/definition';
import { freeSlug, fromSteps, STARTERS, starterSteps, type Starter } from '../../lib/starters';
import * as S from './style';

type Props = {
  /** Without it, the flow is a template for everyone. */
  project?: string;
  flows: Flow[];
  agents: Agent[];
  onClose: () => void;
};

/** A new flow: its name and what it starts from, which can be a copy of a template. */
export function NewFlow({ project, flows, agents, onClose }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const errorMessage = useErrorMessage();
  const words = useWords();
  const templates = project ? flows.filter((f) => f.scope === 'global') : [];
  const [from, setFrom] = useState<string>('blank');
  const [typed, setTyped] = useState<string | null>(null);
  const template = templates.find((f) => `/${f.slug}` === from);
  const suggested =
    template?.name ?? (from === 'blank' ? '' : t(`flows.starter.${from as Starter}.name`));
  const name = typed ?? suggested;

  const create = useMutation({
    mutationFn: () => {
      const first = agents.find((a) => a.is_active);
      const someone = { agent: first?.handle ?? null, role: first?.role || t('flows.word.agent') };
      const slug = freeSlug(
        // With the template's own slug, the copy takes its place in the project.
        template?.name === name ? template.slug : slugify(name, 56) || 'flow',
        flows.filter((f) => f.slug !== template?.slug).map((f) => f.slug),
      );
      return createFlow({
        slug,
        name: name.trim(),
        description: template
          ? template.description
          : from === 'blank'
            ? ''
            : t(`flows.starter.${from as Starter}.about`),
        project,
        ...(template
          ? { based_on: template.slug }
          : { definition: fromSteps(starterSteps(from as Starter, t), words, someone) }),
      });
    },
    onSuccess: (flow) => {
      client.setQueryData(flowKeys.detail(flow.slug, project), flow);
      void client.invalidateQueries({ queryKey: [...flowKeys.all, 'list'] });
      void navigate({ to: '/flows/$slug', params: { slug: flow.slug }, search: { project } });
    },
  });
  const options = [
    ...STARTERS.map((s) => ({
      id: s as string,
      name: t(`flows.starter.${s}.name`),
      about: t(`flows.starter.${s}.about`),
    })),
    ...templates.map((f) => ({
      id: `/${f.slug}`,
      name: f.name,
      about: f.description || t('flows.new.template'),
    })),
  ];
  const form = 'new-flow';
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={project ? t('flows.new.titleIn', { project }) : t('flows.new.titleTemplate')}
      width={560}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            type="submit"
            form={form}
            variant="primary"
            disabled={!name.trim() || create.isPending}
          >
            {t('flows.new.create')}
          </Button>
        </>
      }
    >
      <S.Form
        id={form}
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) create.mutate();
        }}
      >
        <S.Options role="radiogroup" aria-label={t('flows.new.from')}>
          {options.map((o) => (
            <S.Option key={o.id}>
              <input
                type="radio"
                name="from"
                checked={from === o.id}
                onChange={() => setFrom(o.id)}
              />
              <span>
                <b>{o.name}</b>
                <small>{o.about}</small>
              </span>
            </S.Option>
          ))}
        </S.Options>
        <Field label={t('flows.new.name')}>
          <Input
            maxLength={120}
            value={name}
            placeholder={t('flows.new.placeholder')}
            onChange={(e) => setTyped(e.target.value)}
          />
        </Field>
      </S.Form>
      <FormError>{create.error && errorMessage(create.error)}</FormError>
    </Modal>
  );
}
