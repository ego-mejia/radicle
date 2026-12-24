import { useQuery } from '@tanstack/react-query';
import { Github, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton } from '../../../../components/ui/Button';
import { useToast } from '../../../../hooks/useToast';
import {
  fetchGitHubItems,
  fetchTicketGitHub,
  type GitHubItem,
  githubKeys,
  linkGitHubItem,
  unlinkGitHubItem,
} from '../../../../services/api/github';
import type { Ticket } from '../../../../services/api/types';
import { ItemState } from '../../../github/components/ItemState';
import { type Option, PickDialog } from '../../../github/components/PickDialog';
import { useGitHubMutation } from '../../../github/hooks/useGitHubMutation';
import { OpenIssueDialog } from './components/OpenIssueDialog';
import * as S from './style';

type Props = { ticket: Ticket; canEdit: boolean };

const option = (item: GitHubItem): Option => ({
  id: `${item.repo}#${item.number}`,
  label: `#${item.number}`,
  title: item.title,
  icon: <ItemState item={item} iconOnly />,
});

/** The ticket's issues and pull requests, and opening one from here (RAD-198). Hidden in a
 * project without GitHub. */
export function GitHubPanel({ ticket, canEdit }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const [open, setOpen] = useState<'issue' | 'link' | null>(null);
  const close = () => setOpen(null);
  const { data } = useQuery({
    queryKey: githubKeys.ticket(ticket.key),
    queryFn: () => fetchTicketGitHub(ticket.key),
    retry: false,
  });
  const link = useGitHubMutation(({ id }: Option) => {
    const at = id.lastIndexOf('#');
    return linkGitHubItem(ticket.key, id.slice(0, at), Number(id.slice(at + 1)));
  }, close);
  const unlink = useGitHubMutation((item: GitHubItem) =>
    unlinkGitHubItem(ticket.key, item.repo, item.number),
  );
  if (!data || (data.repos.length === 0 && data.items.length === 0)) return null;
  const connected = data.repos.length > 0;

  return (
    <S.Card aria-label="GitHub">
      <h2>
        <Github aria-hidden />
        GitHub
      </h2>
      {data.items.length === 0 && <S.Muted>{t('github.ticketNone')}</S.Muted>}
      {data.items.map((item) => (
        <S.Item key={item.url}>
          <ItemState item={item} iconOnly />
          <a href={item.url} target="_blank" rel="noreferrer" title={item.title}>
            <code>#{item.number}</code> {item.title}
          </a>
          {canEdit && (
            <IconButton
              label={t('github.unlink', { number: item.number })}
              disabled={unlink.isPending}
              onClick={() => unlink.mutate(item)}
            >
              <X />
            </IconButton>
          )}
        </S.Item>
      ))}
      {canEdit && connected && (
        <S.Actions>
          {data.draft && (
            <Button size="sm" onClick={() => setOpen('issue')}>
              {t('github.openIssue')}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => setOpen('link')}>
            {t('github.linkExisting')}
          </Button>
        </S.Actions>
      )}
      {open === 'issue' && data.draft && (
        <OpenIssueDialog
          ticketKey={ticket.key}
          repos={data.repos}
          draft={data.draft}
          onClose={close}
          onOpened={(number) => {
            close();
            toast(t('github.openedToast', { number }));
          }}
        />
      )}
      {open === 'link' && (
        <PickDialog
          title={t('github.linkToTicket', { key: ticket.key })}
          search={t('github.search')}
          queryKey={[...githubKeys.project(ticket.project), 'pick']}
          find={async (q) =>
            (await fetchGitHubItems(ticket.project, { q }, undefined, 12)).items.map(option)
          }
          busy={link.isPending}
          onPick={(picked) => link.mutate(picked)}
          onClose={close}
        />
      )}
    </S.Card>
  );
}
