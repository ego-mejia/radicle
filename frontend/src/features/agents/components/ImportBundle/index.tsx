import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Blocks, Bot, Download, MessageSquareText, Puzzle, Route } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { Field } from '../../../../components/ui/Field';
import { Select } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { Spinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import { agentKeys, fetchAgents } from '../../../../services/api/agents';
import {
  importBundle,
  previewBundle,
  type BundleItem,
  type BundlePlan,
} from '../../../../services/api/bundles';
import { ApiError } from '../../../../services/api/client';
import * as S from './style';

const ICON = { agent: Bot, prompt: MessageSquareText, skill: Puzzle, view: Blocks, tour: Route };
/** What is the person's at once, with nothing to approve, and where it is. */
const OWN = { view: '/views', tour: '/help' } as const;
const isOwn = (kind: string): kind is keyof typeof OWN => kind in OWN;
const TONE = { create: 'accent', update: 'warning', unchanged: 'neutral' } as const;

function Detail({ item }: { item: BundleItem }) {
  const { t } = useTranslation();
  if (isOwn(item.kind)) return <small>{t(`agents.bundle.${item.kind}Note`)}</small>;
  const parts = [item.kind === 'skill' ? item.ref : `@${item.ref}`];
  if (item.kind !== 'agent' && item.version)
    parts.push(t(`agents.bundle.version.${item.action}`, { n: item.version }));
  if (item.kind === 'agent' && item.action === 'create') parts.push(t('agents.bundle.noToken'));
  if (item.new_tasks || item.new_cases)
    parts.push(t('agents.bundle.extras', { tasks: item.new_tasks, cases: item.new_cases }));
  return <small>{parts.join(' · ')}</small>;
}

function Plan({ plan }: { plan: BundlePlan }) {
  const { t } = useTranslation();
  const about = [
    t(`agents.bundle.kind.${plan.kind}`),
    plan.version ? `v${plan.version}` : null,
    plan.radicle_version ? t('agents.bundle.from', { version: plan.radicle_version }) : null,
  ];
  return (
    <>
      <S.Summary>
        <b>{plan.name}</b>
        <span>{about.filter(Boolean).join(' · ')}</span>
      </S.Summary>
      <S.Items aria-label={t('agents.bundle.brings')}>
        {plan.items.map((item) => {
          const Icon = ICON[item.kind];
          return (
            <li key={`${item.kind}:${item.ref}`}>
              <Icon aria-hidden />
              <span>
                <b>{item.name}</b>
                <Detail item={item} />
              </span>
              <Badge tone={TONE[item.action]}>{t(`agents.bundle.action.${item.action}`)}</Badge>
            </li>
          );
        })}
      </S.Items>
      {plan.warnings.length > 0 && (
        <S.Warnings>
          {plan.warnings.map((w) => (
            <li key={w.code}>
              {t(`agents.bundle.warnings.${w.code}`, {
                items: w.items.join(', '),
                defaultValue: w.code,
              })}
            </li>
          ))}
        </S.Warnings>
      )}
      {!isOwn(plan.kind) && <S.Note>{t('agents.bundle.note')}</S.Note>}
      <S.Files>
        <summary>{t('agents.bundle.files', { count: plan.files.length })}</summary>
        <ul>
          {plan.files.map((path) => (
            <li key={path}>
              <code>{path}</code>
            </li>
          ))}
        </ul>
      </S.Files>
    </>
  );
}

type Props = { file: File; onClose: () => void };

/** What a .radicle file brings and what it creates or updates; importing sends every version
 * to To approve (ADR 0054), and a view or a tour is yours at once. A prompt can go to another agent than its own. */
export function ImportBundle({ file, onClose }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [agent, setAgent] = useState('');
  const preview = useQuery({
    queryKey: ['bundles', 'preview', file.name, file.size, file.lastModified, agent],
    queryFn: () => previewBundle(file, agent || undefined),
    retry: false,
  });
  const plan = preview.data;
  const missing =
    preview.error instanceof ApiError && preview.error.problem.type.endsWith('/agent_not_found');
  const forPrompt = plan?.kind === 'prompt' || missing;
  const { data: agents } = useQuery({
    queryKey: agentKeys.all,
    queryFn: fetchAgents,
    enabled: forPrompt,
  });
  const run = useMutation({
    mutationFn: () => importBundle(file, agent || undefined),
    onSuccess: (done) => {
      void queryClient.invalidateQueries();
      const own = isOwn(done.kind);
      const said = own ? (`agents.bundle.arrived.${done.kind}` as const) : 'agents.bundle.imported';
      toast(t(said, { name: done.name }));
      onClose();
      void navigate({ to: isOwn(done.kind) ? OWN[done.kind] : '/approvals' });
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  const changes = plan?.items.filter((i) => i.action !== 'unchanged').length ?? 0;

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('agents.bundle.title', { file: file.name })}
      width={560}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            disabled={!changes || run.isPending}
            onClick={() => run.mutate()}
          >
            <Download aria-hidden />
            {plan && !changes ? t('agents.bundle.nothing') : t('agents.bundle.import')}
          </Button>
        </>
      }
    >
      {forPrompt && agents && (
        <Field label={t('agents.bundle.agent')} hint={t('agents.bundle.agentHint')}>
          <Select
            value={agent || (plan?.items[0]?.ref ?? '')}
            onChange={(e) => setAgent(e.target.value)}
          >
            {!plan && <option value="">{t('agents.bundle.pick')}</option>}
            {agents.map((a) => (
              <option key={a.handle} value={a.handle}>
                {a.display_name} (@{a.handle})
              </option>
            ))}
          </Select>
        </Field>
      )}
      {preview.isPending && <Spinner />}
      {preview.error && <S.Problem role="alert">{errorMessage(preview.error)}</S.Problem>}
      {plan && <Plan plan={plan} />}
    </Modal>
  );
}
