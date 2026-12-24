import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, TicketKey } from '../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../components/ui/Button';
import { useToast } from '../../../../hooks/useToast';
import { relativeTime } from '../../../../lib/format';
import { rqlValue } from '../../../../lib/rql';
import {
  fetchGitHubItems,
  type GitHubFilter,
  type GitHubItem,
  githubKeys,
  linkGitHubItem,
} from '../../../../services/api/github';
import { searchTickets } from '../../../../services/api/tickets';
import { useGitHubMutation } from '../../hooks/useGitHubMutation';
import { ItemState } from '../ItemState';
import { type Option, PickDialog } from '../PickDialog';
import * as S from './style';

type Props = { project: string; filter: GitHubFilter; manyRepos: boolean; canLink: boolean };

/** The tickets of the project that match a key, a number or words. */
async function findTickets(project: string, text: string): Promise<Option[]> {
  const number = /^(?:[a-z][a-z0-9]*-)?(\d+)$/i.exec(text)?.[1];
  const about = number
    ? `key = ${project}-${number}`
    : text
      ? `project = ${project} AND text ~ ${rqlValue(text)}`
      : `project = ${project} AND category != done ORDER BY updated DESC`;
  const { items } = await searchTickets(about, undefined, 12);
  return items.map((ticket) => ({ id: ticket.key, label: ticket.key, title: ticket.title }));
}

/** The issues and pull requests of the connected repos, the last to change first. */
export function ItemList({ project, filter, manyRepos, canLink }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const [linking, setLinking] = useState<GitHubItem | null>(null);
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: githubKeys.items(project, filter),
    queryFn: ({ pageParam }) => fetchGitHubItems(project, filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next_cursor ?? undefined,
    placeholderData: (before) => before,
  });
  const link = useGitHubMutation(
    (v: { ticket: string; item: GitHubItem }) =>
      linkGitHubItem(v.ticket, v.item.repo, v.item.number).then(() => v),
    ({ ticket, item }) => {
      setLinking(null);
      toast(t('github.linkedToast', { number: item.number, key: ticket }));
    },
  );
  const items = data?.pages.flatMap((page) => page.items) ?? [];
  if (data && items.length === 0) return <S.Empty>{t('github.noItems')}</S.Empty>;

  return (
    <>
      <S.Scroller>
        <S.Table aria-label={t('github.items')}>
          <thead>
            <tr>
              <th scope="col">{t('github.item')}</th>
              <th scope="col">{t('github.state')}</th>
              <th scope="col">{t('github.ticket')}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.url}>
                <S.Title>
                  <a href={item.url} target="_blank" rel="noreferrer">
                    {item.kind === 'pr' && <Badge>PR</Badge>}
                    <span>{item.title}</span>
                  </a>
                  <S.Meta>
                    {[
                      `${manyRepos ? item.full_name : ''}#${item.number}`,
                      item.author,
                      item.branch,
                      relativeTime(item.changed_at),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </S.Meta>
                </S.Title>
                <td>
                  <ItemState item={item} />
                </td>
                <td>
                  <S.Tickets>
                    {item.tickets.map((ticket) => (
                      <Link
                        key={ticket.key}
                        to="/t/$key"
                        params={{ key: ticket.key }}
                        title={ticket.title}
                      >
                        <TicketKey>{ticket.key}</TicketKey>
                      </Link>
                    ))}
                    {canLink &&
                      (item.tickets.length ? (
                        <IconButton
                          label={t('github.linkAnother', { number: item.number })}
                          onClick={() => setLinking(item)}
                        >
                          <Plus />
                        </IconButton>
                      ) : (
                        <Button
                          size="sm"
                          aria-label={t('github.linkOne', { number: item.number })}
                          onClick={() => setLinking(item)}
                        >
                          {t('github.link')}
                        </Button>
                      ))}
                  </S.Tickets>
                </td>
              </tr>
            ))}
          </tbody>
        </S.Table>
      </S.Scroller>
      {hasNextPage && (
        <Button disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
          {t('github.more')}
        </Button>
      )}
      {linking && (
        <PickDialog
          title={t('github.linkOne', { number: linking.number })}
          search={t('github.searchTicket')}
          queryKey={['tickets', 'github-pick', project]}
          find={(text) => findTickets(project, text)}
          busy={link.isPending}
          onPick={(option) => link.mutate({ ticket: option.id, item: linking })}
          onClose={() => setLinking(null)}
        />
      )}
    </>
  );
}
