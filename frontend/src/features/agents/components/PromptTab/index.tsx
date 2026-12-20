import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { FormError } from '../../../../components/ui/Field';
import { Input, Textarea } from '../../../../components/ui/Input';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useMe } from '../../../../hooks/useMe';
import { useToast } from '../../../../hooks/useToast';
import { relativeTime } from '../../../../lib/format';
import {
  agentKeys,
  decidePromptVersion,
  fetchPromptVersions,
  proposePromptVersion,
  type Agent,
  type PromptVersion,
} from '../../../../services/api/agents';
import { ViaMcp } from '../ViaMcp';
import * as S from './style';

const TONE = { proposed: 'warning', approved: 'neutral', rejected: 'danger' } as const;

/** The agent's prompt: the version in use, every version, and a form to propose a new one. */
export function PromptTab({ agent }: { agent: Agent }) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const { data: versions } = useQuery({
    queryKey: agentKeys.prompts(agent.handle),
    queryFn: () => fetchPromptVersions(agent.handle),
  });
  const [viewing, setViewing] = useState<number | null>(null);
  const [draft, setDraft] = useState<{ body: string; note: string } | null>(null);
  const refresh = () => void queryClient.invalidateQueries({ queryKey: agentKeys.all });
  const propose = useMutation({
    mutationFn: () => proposePromptVersion(agent.handle, draft!),
    onSuccess: (v) => {
      refresh();
      setDraft(null);
      setViewing(v.number);
      toast(t('agents.prompt.proposed', { n: v.number }));
    },
  });
  const decide = useMutation({
    mutationFn: ({ n, verdict }: { n: number; verdict: 'approve' | 'reject' }) =>
      decidePromptVersion(agent.handle, n, verdict),
    onSuccess: (v) => {
      refresh();
      toast(
        t(`agents.prompt.${v.status === 'approved' ? 'approved' : 'rejected'}`, { n: v.number }),
      );
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  if (!versions) return <PageSpinner />;
  const inUse = versions.find((v) => v.in_use);
  const shown: PromptVersion | undefined =
    versions.find((v) => v.number === viewing) ?? inUse ?? versions[0];
  const canDecide = me.is_instance_admin && me.kind === 'human';

  return (
    <S.Layout>
      <S.Main>
        {draft ? (
          <S.Form
            onSubmit={(e) => {
              e.preventDefault();
              propose.mutate();
            }}
          >
            <Textarea
              aria-label={t('agents.prompt.body')}
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
            />
            <Input
              aria-label={t('agents.prompt.note')}
              placeholder={t('agents.prompt.note')}
              maxLength={200}
              value={draft.note}
              onChange={(e) => setDraft({ ...draft, note: e.target.value })}
            />
            <FormError>{propose.error ? errorMessage(propose.error) : null}</FormError>
            <div>
              <Button onClick={() => setDraft(null)}>{t('common.cancel')}</Button>
              <Button
                type="submit"
                variant="primary"
                disabled={!draft.body.trim() || propose.isPending}
              >
                {t('agents.prompt.propose')}
              </Button>
            </div>
          </S.Form>
        ) : (
          <>
            <S.Bar>
              {shown ? (
                <Badge tone={shown.in_use ? 'accent' : TONE[shown.status]}>
                  {shown.in_use
                    ? t('agents.prompt.inUse', { n: shown.number })
                    : t(`agents.prompt.status.${shown.status}`, { n: shown.number })}
                </Badge>
              ) : (
                <Badge>{t('agents.prompt.none')}</Badge>
              )}
              {shown?.decided_by && (
                <small>
                  {t('agents.prompt.decidedBy', {
                    who: shown.decided_by,
                    when: relativeTime(shown.decided_at ?? shown.created_at),
                  })}
                </small>
              )}
              <span />
              {shown && (
                <Button
                  size="sm"
                  onClick={() =>
                    void navigator.clipboard
                      ?.writeText(shown.body)
                      .then(() => toast(t('agents.prompt.copied')))
                  }
                >
                  <Copy aria-hidden />
                  {t('agents.prompt.copy')}
                </Button>
              )}
              <Button
                size="sm"
                variant="primary"
                onClick={() => setDraft({ body: inUse?.body ?? shown?.body ?? '', note: '' })}
              >
                <Pencil aria-hidden />
                {t('agents.prompt.newVersion')}
              </Button>
            </S.Bar>
            {shown ? (
              <S.Text aria-label={t('agents.prompt.text', { n: shown.number })}>
                {shown.body}
              </S.Text>
            ) : (
              <S.Text>{t('agents.prompt.empty')}</S.Text>
            )}
          </>
        )}
        <ViaMcp tools={['get_prompt', 'propose_prompt_version', 'approve_prompt_version']} />
      </S.Main>
      <S.Versions aria-label={t('agents.prompt.versions')}>
        <h3>{t('agents.prompt.versions')}</h3>
        {versions.map((v) => (
          <S.Version key={v.number} $on={v.number === shown?.number}>
            <button type="button" onClick={() => setViewing(v.number)}>
              v{v.number}
            </button>
            <span>{v.note || t('agents.prompt.noNote')}</span>
            <div>
              <small>
                {relativeTime(v.created_at)}
                {v.proposed_by ? ` · @${v.proposed_by}` : ''}
              </small>
              {v.in_use && <Badge tone="accent">{t('agents.prompt.inUseShort')}</Badge>}
              {v.status === 'proposed' && (
                <Badge tone="warning">{t('agents.prompt.toApprove')}</Badge>
              )}
              {v.status === 'rejected' && (
                <Badge tone="danger">{t('agents.prompt.rejectedShort')}</Badge>
              )}
              {v.status === 'proposed' && canDecide && (
                <>
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => decide.mutate({ n: v.number, verdict: 'approve' })}
                  >
                    <Check aria-hidden />
                    {t('agents.prompt.approve')}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => decide.mutate({ n: v.number, verdict: 'reject' })}
                  >
                    <X aria-hidden />
                    {t('agents.prompt.reject')}
                  </Button>
                </>
              )}
            </div>
          </S.Version>
        ))}
        {versions.length === 0 && <small>{t('agents.prompt.noVersions')}</small>}
      </S.Versions>
    </S.Layout>
  );
}
