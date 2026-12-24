import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AskBox } from '../../../../components/blocks/AskBox';
import { PromptDialog } from '../../../../components/blocks/PromptDialog';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import { nodePath } from '../../../../services/api/folio';
import {
  fetchMilestonePlan,
  fetchPlanPrompt,
  type MilestonePlan as Plan,
  planKeys,
  untiePlan,
  tiePlan,
  validatePlan,
  writeMilestonePlan,
} from '../../../../services/api/milestonePlans';
import { DocContent } from '../../../folio/components/DocContent';
import type { DocNode } from '../../../folio/components/DocContent/anchors';
import { NoPlan } from './components/NoPlan';
import { PickPage } from './components/PickPage';
import { PlanChanges } from './components/PlanChanges';
import { PlanHead } from './components/PlanHead';
import { PlanHistory } from './components/PlanHistory';
import * as S from './style';

type Props = { project: string; milestone: string };
type Dialog = 'validate' | 'prompt' | 'page' | 'untie';

/** The plan of a milestone (RAD-212): your Claude writes it, you validate it, and you copy it
 * for your Claude to run. */
export function MilestonePlan({ project, milestone }: Props) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [counts, setCounts] = useState(false);
  const plan = useQuery({
    queryKey: planKeys.one(project, milestone),
    queryFn: () => fetchMilestonePlan(project, milestone),
  });
  const prompt = useQuery({
    queryKey: planKeys.prompt(project, milestone, i18n.language),
    queryFn: () => fetchPlanPrompt(project, milestone, i18n.language),
    enabled: dialog === 'prompt',
    // It lists the tickets left, and those change.
    staleTime: 0,
  });
  const onError = (e: unknown) => toast(errorMessage(e), 'error');
  const keep = (saved: Plan) => {
    setDialog(null);
    client.setQueryData(planKeys.one(project, milestone), saved);
    void client.invalidateQueries({ queryKey: ['folio'] });
  };
  const start = useMutation({
    mutationFn: () =>
      writeMilestonePlan(project, milestone, {
        language: i18n.language.startsWith('es') ? 'es' : 'en',
        send: false,
      }),
    onSuccess: (saved) => {
      keep(saved);
      void navigate({ to: `${nodePath(saved.page!)}/edit` });
    },
    onError,
  });
  const pick = useMutation({
    mutationFn: (node: string) => tiePlan(project, milestone, node),
    onSuccess: keep,
  });
  const validate = useMutation({
    mutationFn: () => validatePlan(project, milestone),
    onSuccess: (saved) => {
      keep(saved);
      setCounts(false);
      toast(t('milestones.plan.done'));
    },
    onError,
  });
  const untie = useMutation({
    mutationFn: () => untiePlan(project, milestone),
    onSuccess: () => {
      setDialog(null);
      toast(t('milestones.plan.untied'));
      return client.invalidateQueries({ queryKey: planKeys.one(project, milestone) });
    },
    onError,
  });

  if (plan.isPending) return <PageSpinner />;
  if (!plan.data)
    return (
      <LoadFailed
        error={plan.error}
        notFound={t('milestones.notFound')}
        onRetry={() => void plan.refetch()}
      />
    );
  const { page, validated, draft, changes } = plan.data;
  const ask = (what: 'ask' | 'change') => (
    <AskBox
      label={t(`milestones.plan.${what}.label`)}
      hint={t(`milestones.plan.${what}.hint`)}
      prompt={(text) => t(`milestones.plan.${what}.prompt`, { project, name: milestone, text })}
    />
  );
  const picker = dialog === 'page' && (
    <PickPage
      error={pick.error && errorMessage(pick.error)}
      onPick={(node) => pick.mutate(node)}
      onClose={() => {
        pick.reset();
        setDialog(null);
      }}
    />
  );
  if (!page)
    return (
      <>
        <NoPlan
          plan={plan.data}
          ask={ask('ask')}
          busy={start.isPending}
          onStart={() => start.mutate()}
          onPick={() => setDialog('page')}
        />
        {picker}
      </>
    );

  // With both, what changed comes first: it is what there is to decide.
  const comparing = Boolean(validated && draft) && !counts;
  const text = (validated && (counts || !draft) ? validated : draft)?.content_json as
    DocNode | undefined;
  return (
    <S.Wrap>
      <PlanHead
        plan={{ ...plan.data, page }}
        counts={counts}
        onCounts={setCounts}
        onValidate={() => setDialog('validate')}
        onCopy={() => setDialog('prompt')}
        onPick={() => setDialog('page')}
        onUntie={() => setDialog('untie')}
      />
      <S.Page aria-label={page.title}>
        {comparing ? (
          <PlanChanges blocks={changes} />
        ) : text ? (
          <DocContent doc={text} />
        ) : (
          <S.Muted>{t('milestones.plan.noText')}</S.Muted>
        )}
      </S.Page>
      {plan.data.can_write && ask('change')}
      <PlanHistory plan={plan.data} />
      {picker}
      {dialog === 'prompt' && (
        <PromptDialog
          title={t('milestones.plan.promptTitle', { name: milestone })}
          help={t('milestones.plan.promptHelp')}
          copied={t('blocks.ask.copied')}
          prompt={prompt.data}
          error={prompt.error}
          onClose={() => setDialog(null)}
        />
      )}
      <ConfirmDialog
        open={dialog === 'validate'}
        danger={false}
        title={t('milestones.plan.validateTitle')}
        message={t('milestones.plan.validateText', { n: (plan.data.history[0]?.number ?? 0) + 1 })}
        confirmLabel={t('milestones.plan.validate')}
        onConfirm={() => !validate.isPending && validate.mutate()}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === 'untie'}
        title={t('milestones.plan.untieTitle')}
        message={t('milestones.plan.untieText', { title: page.title })}
        confirmLabel={t('milestones.plan.untie')}
        onConfirm={() => !untie.isPending && untie.mutate()}
        onCancel={() => setDialog(null)}
      />
    </S.Wrap>
  );
}
