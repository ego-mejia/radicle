import { KeyRound, RefreshCw, TriangleAlert, Unplug } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { Modal } from '../../../../components/ui/Modal';
import { relativeTime } from '../../../../lib/format';
import {
  disconnectGitHub,
  type GitHubConnection,
  type GitHubRepo,
  syncGitHub,
} from '../../../../services/api/github';
import { useGitHubMutation } from '../../hooks/useGitHubMutation';
import { ConnectForm } from '../ConnectForm';
import * as S from './style';

type Props = {
  project: string;
  host: string;
  repo: GitHubRepo & { connection: GitHubConnection };
  canSync: boolean;
  canManage: boolean;
};

/** Without someone changing the token or the address, trying again won't help. */
const NEEDS_SOMEONE = ['github_token', 'github_access', 'github_moved', 'github_other_repo'];

/** A connected repo: whose token it uses, when it was read last, and what went wrong. */
export function ConnectionBar({ project, host, repo, canSync, canManage }: Props) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState<'token' | 'disconnect' | null>(null);
  const close = () => setOpen(null);
  const { connection } = repo;
  const { problem } = connection;
  const sync = useGitHubMutation(() => syncGitHub(project, repo.name));
  const disconnect = useGitHubMutation(() => disconnectGitHub(project, repo.name), close);
  const problemKey = `github.problems.${problem}`;

  return (
    <S.Bar aria-label={connection.full_name}>
      <S.Row>
        <Badge tone={problem ? 'danger' : 'accent'}>
          {problem ? t('github.withProblem') : t('github.connected')}
        </Badge>
        <a href={`https://${host}/${connection.full_name}`} target="_blank" rel="noreferrer">
          {connection.full_name}
        </a>
        <S.Meta>
          {t('github.whose', { login: connection.login })}
          {connection.synced_at &&
            ` · ${t('github.read', { when: relativeTime(connection.synced_at) })}`}
        </S.Meta>
        <S.Spacer />
        {canSync && (
          <Button size="sm" disabled={sync.isPending} onClick={() => sync.mutate(undefined)}>
            <RefreshCw aria-hidden />
            {t('github.readNow')}
          </Button>
        )}
        {canManage && (
          <>
            <Button size="sm" onClick={() => setOpen('token')}>
              <KeyRound aria-hidden />
              {t('github.changeToken')}
            </Button>
            <Button size="sm" variant="danger" onClick={() => setOpen('disconnect')}>
              <Unplug aria-hidden />
              {t('github.disconnect')}
            </Button>
          </>
        )}
      </S.Row>
      {problem && (
        <S.Alert role="alert">
          <TriangleAlert aria-hidden />
          <span>
            {i18n.exists(problemKey)
              ? t(problemKey as 'github.problems.github_token')
              : connection.problem_detail}{' '}
            {!NEEDS_SOMEONE.includes(problem) && t('github.triesAgain')}
          </span>
        </S.Alert>
      )}
      {connection.broad && (
        <S.Alert role="note">
          <TriangleAlert aria-hidden />
          <span>{t('github.broad', { login: connection.login })}</span>
        </S.Alert>
      )}
      <Modal
        open={open === 'token'}
        onOpenChange={(next) => !next && close()}
        title={t('github.changeToken')}
      >
        <ConnectForm project={project} host={host} repos={[repo]} onDone={close} onCancel={close} />
      </Modal>
      <ConfirmDialog
        open={open === 'disconnect'}
        title={t('github.disconnectTitle', { repo: connection.full_name })}
        message={t('github.disconnectText')}
        confirmLabel={t('github.disconnect')}
        onConfirm={() => disconnect.mutate(undefined)}
        onCancel={close}
      />
    </S.Bar>
  );
}
