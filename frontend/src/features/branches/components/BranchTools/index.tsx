import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDownToLine, ExternalLink, GitPullRequest, Link2, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BranchStage } from '../../../../components/blocks/types';
import { AnchorButton, Button } from '../../../../components/ui/Button';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { Select } from '../../../../components/ui/Input';
import { useToast } from '../../../../hooks/useToast';
import { relativeTime } from '../../../../lib/format';
import {
  type BranchPart,
  type BranchRef,
  branchKeys,
  changeBranch,
  forgetBranch,
  openPull,
  type RepoBranches,
  updateBranch,
} from '../../../../services/api/branches';
import { githubKeys } from '../../../../services/api/github';
import { PickDialog } from '../../../github/components/PickDialog';
import { useGitHubError } from '../../../github/hooks/useGitHubError';
import { findTickets } from '../../../github/lib/findTickets';
import { PullDialog } from '../PullDialog';
import * as S from './style';

type Props = {
  project: string;
  repo: RepoBranches;
  part: BranchPart;
  ticket: string | null;
  canEdit: boolean;
};

const STAGES: BranchStage[] = ['plan', 'dev', 'review', 'tests', 'ready'];
type Asking = 'update' | 'pull' | 'ticket' | null;

/** The last commits of a branch and what can be done with it. What changes GitHub asks first. */
export function BranchTools({ project, repo, part, ticket, canEdit }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorText = useGitHubError();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState<Asking>(null);
  const { branch, base, pull_draft } = part;
  const ref: BranchRef = { repo: repo.repo, branch };
  const act = useMutation({
    mutationFn: async (v: { run: () => Promise<void>; done: string }) => {
      await v.run();
      return v.done;
    },
    onSuccess: (done) => {
      setAsking(null);
      toast(done);
    },
    onError: (error) => asking !== 'pull' && toast(errorText(error), 'error'),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: branchKeys.all }),
        queryClient.invalidateQueries({ queryKey: githubKeys.all }),
      ]),
  });
  const open = part.state !== 'merged';
  const link = part.pull?.url ?? part.url;
  const said = part.by && !part.on_github;

  return (
    <S.Tools>
      {part.commits.length > 0 && open && (
        <S.Commits aria-label={t('branches.commits')}>
          {part.commits.map((c) => (
            <li key={c.sha}>
              <code>{c.sha.slice(0, 7)}</code>
              <span>{c.message}</span>
              <time dateTime={c.at}>{relativeTime(c.at)}</time>
            </li>
          ))}
        </S.Commits>
      )}
      {said && open && <S.Said>{t('branches.said', { name: part.by!.display_name })}</S.Said>}
      {part.conflicts && <S.Conflicts>{t('branches.conflicts', { base })}</S.Conflicts>}
      <S.Actions>
        {canEdit && open && !!part.behind && part.on_github && (
          <Button size="sm" onClick={() => setAsking('update')}>
            <ArrowDownToLine aria-hidden />
            {t('branches.update.action')}
          </Button>
        )}
        {canEdit && pull_draft && (
          <Button size="sm" onClick={() => setAsking('pull')}>
            <GitPullRequest aria-hidden />
            {t('branches.pull.action')}
          </Button>
        )}
        {canEdit && open && (
          <>
            <Button size="sm" onClick={() => setAsking('ticket')}>
              <Link2 aria-hidden />
              {t(ticket ? 'branches.ticket.change' : 'branches.ticket.link')}
            </Button>
            <Select
              aria-label={t('branches.stage')}
              value={part.stage_chosen ? (part.stage ?? '') : ''}
              disabled={act.isPending}
              onChange={(e) => {
                const stage = (e.target.value || null) as BranchStage | null;
                act.mutate({
                  run: () => changeBranch(project, { ...ref, stage }),
                  done: t('branches.saved'),
                });
              }}
            >
              <option value="">{t('branches.auto')}</option>
              {STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  {t(`blocks.branches.stages.${stage}`)}
                </option>
              ))}
            </Select>
          </>
        )}
        {link && (
          <AnchorButton size="sm" variant="ghost" href={link} target="_blank" rel="noreferrer">
            <ExternalLink aria-hidden />
            {part.pull ? `PR #${part.pull.number}` : 'GitHub'}
          </AnchorButton>
        )}
        {canEdit && said && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              act.mutate({ run: () => forgetBranch(project, ref), done: t('branches.forgotten') })
            }
          >
            <X aria-hidden />
            {t('branches.forget')}
          </Button>
        )}
      </S.Actions>
      {asking === 'update' && (
        <ConfirmDialog
          open
          danger={false}
          title={t('branches.update.title', { base })}
          message={t('branches.update.ask', { branch, base, count: part.behind ?? 0 })}
          confirmLabel={act.isPending ? t('branches.update.busy') : t('branches.update.yes')}
          onCancel={() => setAsking(null)}
          onConfirm={() =>
            !act.isPending &&
            act.mutate({
              run: () => updateBranch(project, ref),
              done: t('branches.update.done', { branch, base }),
            })
          }
        />
      )}
      {asking === 'pull' && pull_draft && (
        <PullDialog
          repo={repo}
          part={{ ...part, pull_draft }}
          busy={act.isPending}
          error={act.error ? errorText(act.error) : null}
          onClose={() => {
            act.reset();
            setAsking(null);
          }}
          onOpen={(pull) =>
            act.mutate({ run: () => openPull(project, pull), done: t('branches.pull.done') })
          }
        />
      )}
      {asking === 'ticket' && (
        <PickDialog
          title={t('branches.ticket.title')}
          search={t('branches.ticket.search')}
          queryKey={['tickets', 'pick', project]}
          find={(text) => findTickets(project, text)}
          busy={act.isPending}
          onClose={() => setAsking(null)}
          onPick={(option) =>
            act.mutate({
              run: () => changeBranch(project, { ...ref, ticket: option.id }),
              done: t('branches.ticket.done', { key: option.id }),
            })
          }
        />
      )}
    </S.Tools>
  );
}
