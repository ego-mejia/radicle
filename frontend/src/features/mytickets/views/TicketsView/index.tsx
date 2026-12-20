import { useNavigate, useSearch } from '@tanstack/react-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { TicketTable } from '../../../../components/TicketTable';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { Tabs } from '../../../../components/ui/Tabs';
import { useTicketSearch } from '../../../list/hooks/useTicketSearch';
import { TicketPanel } from '../../../tickets/components/TicketPanel';
import * as S from './style';

export type TicketsScope = 'open' | 'mine';

const TICKETS_QUERY: Record<TicketsScope, string> = {
  open: 'category != done ORDER BY updated DESC',
  mine: 'assignee = currentUser() AND category != done ORDER BY priority DESC, due ASC',
};

/** Tickets, the section (ADR 0047): the open tickets of every project you can see. */
export function TicketsView() {
  const { t } = useTranslation();
  const { scope = 'open', t: openKey } = useSearch({ strict: false }) as {
    scope?: TicketsScope;
    t?: string;
  };
  const navigate = useNavigate();
  const go = (search: { scope?: TicketsScope; t?: string }) =>
    void navigate({
      to: '/tickets',
      search: { scope: search.scope === 'mine' ? 'mine' : undefined, t: search.t },
    });
  const search = useTicketSearch(TICKETS_QUERY[scope]);
  const { fetchNextPage, hasNextPage, isFetchingNextPage } = search;
  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  return (
    <>
      <PageTitle
        title={t('ticketsView.title')}
        subtitle={search.isPending ? undefined : t('ticketsView.subtitle', { count: search.total })}
      />
      <S.Scopes>
        <Tabs<TicketsScope>
          label={t('ticketsView.scope')}
          value={scope}
          onChange={(next) => go({ scope: next })}
          tabs={[
            { id: 'open', label: t('ticketsView.scopes.open') },
            { id: 'mine', label: t('ticketsView.scopes.mine') },
          ]}
        />
      </S.Scopes>
      {search.isPending ? (
        <PageSpinner />
      ) : search.items.length === 0 ? (
        <EmptyState
          plant="pot"
          title={t(`ticketsView.empty.${scope}.title`)}
          text={t(`ticketsView.empty.${scope}.text`)}
        />
      ) : (
        <TicketTable
          tickets={search.items}
          total={search.total}
          onOpen={(key) => go({ scope, t: key })}
          hasMore={!!hasNextPage}
          loadingMore={isFetchingNextPage}
          onLoadMore={loadMore}
        />
      )}
      <TicketPanel ticketKey={openKey} onClose={() => go({ scope })} />
    </>
  );
}
