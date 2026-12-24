import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, ButtonLink } from '../../../../components/ui/Button';
import { Switch } from '../../../../components/ui/Switch';
import { useMe } from '../../../../hooks/useMe';
import {
  type GitHubConnection,
  type GitHubRepo,
  type GitHubWebhook,
  newGitHubWebhook,
  setIssuesToInbox,
} from '../../../../services/api/github';
import { useGitHubMutation } from '../../hooks/useGitHubMutation';
import { WebhookDialog } from '../WebhookDialog';
import * as S from './style';

type Connected = GitHubRepo & { connection: GitHubConnection };
type Props = {
  project: string;
  host: string;
  repos: Connected[];
  /** GitHub can reach this Radicle, so it can call when something changes. */
  webhooks: boolean;
  canManage: boolean;
};

const EVENTS = ['push', 'pr', 'issue'] as const;

/** What happens by itself with a connected repo: new issues, events and how soon it knows. */
export function SideCards({ project, host, repos, webhooks, canManage }: Props) {
  const { t } = useTranslation();
  const me = useMe();
  const [made, setMade] = useState<{ repo: Connected; webhook: GitHubWebhook } | null>(null);
  const inbox = useGitHubMutation((v: { name: string; on: boolean }) =>
    setIssuesToInbox(project, v.name, v.on),
  );
  const webhook = useGitHubMutation(
    async (repo: Connected) => ({ repo, webhook: await newGitHubWebhook(project, repo.name) }),
    setMade,
  );
  return (
    <S.Side>
      <S.Card>
        <h2>{t('github.newIssues')}</h2>
        {repos.map((repo) => (
          <Switch
            key={repo.name}
            checked={repo.connection.issues_to_inbox}
            disabled={!canManage || inbox.isPending}
            onChange={(on) => inbox.mutate({ name: repo.name, on })}
          >
            {t('github.toInbox')}
            {repos.length > 1 && <code>{repo.full_name}</code>}
          </Switch>
        ))}
        <p>{t('github.toInboxHelp')}</p>
      </S.Card>
      <S.Card>
        <h2>{t('github.events')}</h2>
        <ul>
          {EVENTS.map((event) => (
            <li key={event}>{t(`github.eventNames.${event}`)}</li>
          ))}
        </ul>
        <p>{t('github.eventsHelp')}</p>
        {me.is_instance_admin && (
          <ButtonLink size="sm" to="/admin" search={{ tab: 'integrations' }}>
            {t('github.useEvents')}
          </ButtonLink>
        )}
      </S.Card>
      <S.Card>
        <h2>{t('github.howSoon')}</h2>
        <p>{t(webhooks ? 'github.everyTwoOrNow' : 'github.everyTwo')}</p>
        {webhooks &&
          canManage &&
          repos.map((repo) => (
            <Button
              key={repo.name}
              size="sm"
              disabled={webhook.isPending}
              onClick={() => webhook.mutate(repo)}
            >
              {t(repo.connection.webhook ? 'github.webhookAgain' : 'github.webhookNew')}
              {repos.length > 1 && ` · ${repo.name}`}
            </Button>
          ))}
      </S.Card>
      {made && (
        <WebhookDialog
          host={host}
          fullName={made.repo.connection.full_name}
          webhook={made.webhook}
          onClose={() => setMade(null)}
        />
      )}
    </S.Side>
  );
}
