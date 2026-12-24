import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { MessageSquareText, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Branches } from '../../../../components/blocks/Branches';
import { BlockView } from '../../../../components/blocks/BlockView';
import { PromptDialog } from '../../../../components/blocks/PromptDialog';
import { TicketKey } from '../../../../components/ui/Badge';
import { Button, ButtonLink } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { Segmented } from '../../../../components/ui/Segmented';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { relativeTime } from '../../../../lib/format';
import { can } from '../../../../lib/permissions';
import { branchKeys, fetchBranches, type RepoBranches } from '../../../../services/api/branches';
import { syncGitHub } from '../../../../services/api/github';
import { useGitHubMutation } from '../../../github/hooks/useGitHubMutation';
import { ProjectHeader } from '../../../projects/components/ProjectHeader';
import { useProject } from '../../../projects/hooks/useProject';
import { BranchTools } from '../../components/BranchTools';
import { drawn, hidden, partOf } from '../../lib/branches';
import * as S from './style';

const ticketLink = (key: string) => (
  <Link to="/t/$key" params={{ key }}>
    <TicketKey>{key}</TicketKey>
  </Link>
);

/** The project's Branches tab: which one each comes from, its ticket and how far it is
 * (RAD-171). */
export function BranchesView() {
  const { t, i18n } = useTranslation();
  const key = useParams({ from: '/app/p/$key/branches' }).key.toUpperCase();
  const { who } = useSearch({ from: '/app/p/$key/branches' });
  const navigate = useNavigate({ from: '/p/$key/branches' });
  const [asking, setAsking] = useState(false);
  const lang = i18n.language.startsWith('es') ? 'es' : 'en';
  const project = useProject(key);
  const branches = useQuery({
    queryKey: branchKeys.project(key, lang),
    queryFn: () => fetchBranches(key, lang),
    refetchInterval: 30_000, // agents tell how they go while you look
  });
  const sync = useGitHubMutation(
    async (repos: RepoBranches[]) => {
      for (const repo of repos) await syncGitHub(key, repo.repo);
    },
    () => void branches.refetch(),
  );
  if (project.isPending || branches.isPending) return <PageSpinner />;
  if (!project.data || !branches.data) {
    const failed = project.data ? branches : project;
    return (
      <LoadFailed
        error={failed.error}
        notFound={t('board.notFound')}
        onRetry={() => void failed.refetch()}
      />
    );
  }

  const { repos, blocks } = branches.data;
  const mine = who === 'mine';
  const shown = drawn(branches.data, mine);
  const connected = repos.filter((r) => r.connected);
  const tiles = blocks.find((b) => b.type === 'tiles');
  const canEdit = can(project.data, 'ticket.edit');
  const read = connected.map((r) => r.synced_at).filter((at) => at !== null);
  const ask = (
    <Button onClick={() => setAsking(true)}>
      <MessageSquareText aria-hidden />
      {t('branches.ask.action')}
    </Button>
  );

  return (
    <>
      <ProjectHeader project={project.data} />
      {repos.length === 0 ? (
        <EmptyState
          title={t('branches.noRepos')}
          text={t('branches.noReposText')}
          action={
            <ButtonLink to="/p/$key/context" params={{ key }}>
              {t('github.toContext')}
            </ButtonLink>
          }
        />
      ) : repos.every((r) => r.groups.length === 0) ? (
        <EmptyState
          title={t('branches.none')}
          text={t(connected.length ? 'branches.noneText' : 'branches.notConnected')}
          action={
            <S.Buttons>
              {connected.length === 0 && (
                <ButtonLink to="/p/$key/github" params={{ key }} search={{}} variant="primary">
                  {t('branches.connect')}
                </ButtonLink>
              )}
              {ask}
            </S.Buttons>
          }
        />
      ) : (
        <S.Page>
          {tiles && <BlockView block={tiles} />}
          <S.Bar>
            <Segmented
              label={t('branches.whose')}
              value={mine ? 'mine' : 'all'}
              options={[
                { value: 'all', label: t('branches.all') },
                { value: 'mine', label: t('branches.mine') },
              ]}
              onChange={(next) =>
                void navigate({ search: { who: next === 'mine' ? 'mine' : undefined } })
              }
            />
            <S.Spacer />
            {read.length > 0 && (
              <S.Muted>{t('branches.read', { when: relativeTime(read.sort()[0]!) })}</S.Muted>
            )}
            {canEdit && connected.length > 0 && (
              <Button disabled={sync.isPending} onClick={() => sync.mutate(connected)}>
                <RefreshCw aria-hidden />
                {t(sync.isPending ? 'branches.reading' : 'branches.readNow')}
              </Button>
            )}
            {ask}
          </S.Bar>
          {shown.map(({ repo, block }) => (
            <S.Repo key={repo.repo} aria-label={repo.full_name ?? repo.repo}>
              {(repos.length > 1 || repo.problem) && (
                <S.Title>
                  <h2>{repo.full_name ?? repo.repo}</h2>
                  {repo.problem && <p role="alert">{repo.problem}</p>}
                </S.Title>
              )}
              {block ? (
                <Branches
                  trunk={block.trunk}
                  bases={block.bases}
                  ticket={ticketLink}
                  extra={(p) => {
                    const found = partOf(repo, p);
                    return (
                      found && (
                        <BranchTools project={key} repo={repo} canEdit={canEdit} {...found} />
                      )
                    );
                  }}
                />
              ) : (
                <S.Muted>{t(mine ? 'branches.noneMine' : 'branches.none')}</S.Muted>
              )}
              <S.Notes>
                {!repo.connected && repo.groups.length > 0 && <li>{t('branches.onlySaid')}</li>}
                {hidden(repo) > 0 && <li>{t('branches.more', { count: hidden(repo) })}</li>}
                {repo.older > 0 && <li>{t('branches.older', { count: repo.older })}</li>}
              </S.Notes>
            </S.Repo>
          ))}
        </S.Page>
      )}
      {asking && (
        <PromptDialog
          title={t('branches.ask.title')}
          help={t('branches.ask.help')}
          prompt={t('branches.ask.prompt', { key })}
          copied={t('blocks.ask.copied')}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}
