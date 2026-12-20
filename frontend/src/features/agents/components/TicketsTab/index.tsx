import { useNavigate } from '@tanstack/react-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { TicketTable } from '../../../../components/TicketTable';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useTicketSearch } from '../../../list/hooks/useTicketSearch';
import { ViaMcp } from '../ViaMcp';

/** Every ticket of the agent, open or closed, newest change first. */
export function TicketsTab({ handle }: { handle: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const search = useTicketSearch(`assignee = ${handle} ORDER BY updated DESC`);
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = search;
  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);
  if (search.isPending) return <PageSpinner />;
  return (
    <>
      {search.items.length === 0 ? (
        <EmptyState plant="pot" title={t('agents.noTickets')} />
      ) : (
        <TicketTable
          tickets={search.items}
          total={search.total}
          onOpen={(key) => void navigate({ to: '/t/$key', params: { key } })}
          hasMore={!!hasNextPage}
          loadingMore={isFetchingNextPage}
          onLoadMore={loadMore}
        />
      )}
      <ViaMcp tools={['my_tickets', `search_tickets assignee = ${handle}`]} />
    </>
  );
}
