import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, ButtonLink } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { Input, Select } from '../../../../components/ui/Input';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { SettingsCard } from '../../../../components/ui/SettingsCard';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useDebounced } from '../../../../hooks/useDebounced';
import { can } from '../../../../lib/permissions';
import {
  fetchProjectGitHub,
  type GitHubConnection,
  type GitHubItem,
  githubKeys,
  type GitHubRepo,
} from '../../../../services/api/github';
import { ProjectHeader } from '../../../projects/components/ProjectHeader';
import { useProject } from '../../../projects/hooks/useProject';
import { ConnectForm } from '../../components/ConnectForm';
import { ConnectionBar } from '../../components/ConnectionBar';
import { ItemList } from '../../components/ItemList';
import { SideCards } from '../../components/SideCards';
import * as S from './style';

type Connected = GitHubRepo & { connection: GitHubConnection };
const isConnected = (repo: GitHubRepo): repo is Connected => repo.connection !== null;

/** The project's GitHub tab: its issues and pull requests next to its tickets (RAD-198). */
export function GitHubView() {
  const { t } = useTranslation();
  const { key } = useParams({ from: '/app/p/$key/github' });
  const search = useSearch({ from: '/app/p/$key/github' });
  const navigate = useNavigate({ from: '/p/$key/github' });
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 250);
  const project = useProject(key.toUpperCase());
  const github = useQuery({
    queryKey: githubKeys.project(key.toUpperCase()),
    queryFn: () => fetchProjectGitHub(key.toUpperCase()),
    refetchInterval: 60_000, // the server reads GitHub by itself
  });
  if (project.isPending || github.isPending) return <PageSpinner />;
  if (!project.data || !github.data) {
    const failed = project.data ? github : project;
    return (
      <LoadFailed
        error={failed.error}
        notFound={t('board.notFound')}
        onRetry={() => void failed.refetch()}
      />
    );
  }

  const { repos, host, webhooks } = github.data;
  const connected = repos.filter(isConnected);
  const waiting = repos.filter((repo) => !isConnected(repo));
  const canManage = can(project.data, 'project.settings');
  const canEdit = can(project.data, 'ticket.edit');
  const at = { project: project.data.key, host };
  const go = (next: Partial<typeof search>) =>
    void navigate({ search: { ...search, ...next }, replace: true });

  return (
    <>
      <ProjectHeader project={project.data} />
      {repos.length === 0 ? (
        <EmptyState
          title={t('github.none', { host })}
          text={t('github.noneText')}
          action={
            <ButtonLink to="/p/$key/context" params={{ key }}>
              {t('github.toContext')}
            </ButtonLink>
          }
        />
      ) : connected.length === 0 ? (
        <S.Narrow>
          <SettingsCard title={t('github.connectTitle')} help={t('github.connectText')}>
            {canManage ? <ConnectForm {...at} repos={waiting} /> : <p>{t('github.onlyAdmins')}</p>}
          </SettingsCard>
        </S.Narrow>
      ) : (
        <S.Page>
          <S.Bars>
            {connected.map((repo) => (
              <ConnectionBar
                key={repo.name}
                {...at}
                repo={repo}
                canSync={canEdit}
                canManage={canManage}
              />
            ))}
            {canManage && waiting.length > 0 && !adding && (
              <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
                <Plus aria-hidden />
                {t('github.another')}
              </Button>
            )}
          </S.Bars>
          {adding && waiting.length > 0 && (
            <S.Narrow>
              <SettingsCard title={t('github.another')}>
                <ConnectForm
                  {...at}
                  repos={waiting}
                  onDone={() => setAdding(false)}
                  onCancel={() => setAdding(false)}
                />
              </SettingsCard>
            </S.Narrow>
          )}
          <S.Columns>
            <S.Main>
              <S.Filters role="search">
                <Input
                  aria-label={t('github.search')}
                  placeholder={t('github.search')}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
                {connected.length > 1 && (
                  <Select
                    aria-label={t('github.repo')}
                    value={search.repo ?? ''}
                    onChange={(e) => go({ repo: e.target.value || undefined })}
                  >
                    <option value="">{t('github.filters.allRepos')}</option>
                    {connected.map((repo) => (
                      <option key={repo.name} value={repo.name}>
                        {repo.connection.full_name}
                      </option>
                    ))}
                  </Select>
                )}
                <Select
                  aria-label={t('github.kind')}
                  value={search.kind ?? ''}
                  onChange={(e) =>
                    go({ kind: (e.target.value || undefined) as GitHubItem['kind'] | undefined })
                  }
                >
                  <option value="">{t('github.filters.both')}</option>
                  <option value="issue">{t('github.filters.issue')}</option>
                  <option value="pr">{t('github.filters.pr')}</option>
                </Select>
                <Select
                  aria-label={t('github.state')}
                  value={search.state ?? ''}
                  onChange={(e) =>
                    go({ state: (e.target.value || undefined) as GitHubItem['state'] | undefined })
                  }
                >
                  <option value="">{t('github.filters.anyState')}</option>
                  <option value="open">{t('github.filters.open')}</option>
                  <option value="closed">{t('github.filters.closed')}</option>
                  <option value="merged">{t('github.filters.merged')}</option>
                </Select>
                <Select
                  aria-label={t('github.ticket')}
                  value={search.linked ?? ''}
                  onChange={(e) =>
                    go({ linked: (e.target.value || undefined) as 'yes' | 'no' | undefined })
                  }
                >
                  <option value="">{t('github.filters.anyTicket')}</option>
                  <option value="yes">{t('github.filters.linked')}</option>
                  <option value="no">{t('github.filters.unlinked')}</option>
                </Select>
              </S.Filters>
              <ItemList
                project={project.data.key}
                filter={{
                  repo: connected.some((r) => r.name === search.repo) ? search.repo : undefined,
                  kind: search.kind,
                  state: search.state,
                  linked: search.linked ? search.linked === 'yes' : undefined,
                  q: q || undefined,
                }}
                manyRepos={connected.length > 1}
                canLink={canEdit}
              />
            </S.Main>
            <SideCards {...at} repos={connected} webhooks={webhooks} canManage={canManage} />
          </S.Columns>
        </S.Page>
      )}
    </>
  );
}
