import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BlockView } from '../../../../components/blocks/BlockView';
import type { Block } from '../../../../components/blocks/types';
import { Button } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { Tabs } from '../../../../components/ui/Tabs';
import {
  fetchNotebook,
  fetchNotebookSummary,
  notebookKeys,
  type NotebookOrder,
  type NotebookTab,
} from '../../../../services/api/notebook';
import { ViaMcp } from '../../../agents/components/ViaMcp';
import { NoteEntry } from '../../components/NoteEntry';
import { QuickAdd } from '../../components/QuickAdd';
import { closedGroups, pendingGroups, shortDay, type Group } from '../../lib/groups';
import { localDay } from '../../../../lib/format';
import * as S from './style';

/** /notebook (RAD-166): your own notebook, one endless page of Pending and another of Closed,
 * with where you left off on top. Nobody else sees it. */
export function NotebookView() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? 'en';
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { tab?: NotebookTab };
  const tab: NotebookTab = search.tab === 'closed' ? 'closed' : 'pending';
  const [order, setOrder] = useState<NotebookOrder>('due');
  const today = localDay();
  const summary = useQuery({
    queryKey: notebookKeys.summary(lang),
    queryFn: () => fetchNotebookSummary(lang),
  });
  const page = useInfiniteQuery({
    queryKey: notebookKeys.page(tab, order),
    queryFn: ({ pageParam }) => fetchNotebook(tab, order, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
  });
  const counts = page.data?.pages[0]?.counts;
  const items = page.data?.pages.flatMap((p) => p.items) ?? [];
  const groups = tab === 'closed' ? closedGroups(items) : pendingGroups(items, order, today);
  const title = (g: Group) =>
    g.kind === 'day' ? shortDay(g.day!, lang) : t(`notebook.group.${g.kind}`);

  return (
    <S.Page>
      <PageTitle
        title={t('notebook.title')}
        subtitle={t('notebook.subtitle')}
        actions={<ViaMcp tools={['get_notebook_summary', 'add_notes']} />}
      />
      {summary.data && (
        <S.Recap>
          {(summary.data.blocks.slice(0, 2) as unknown as Block[]).map((block) => (
            <BlockView key={block.type} block={block} />
          ))}
        </S.Recap>
      )}
      <QuickAdd today={today} />
      <S.Bar>
        <Tabs<NotebookTab>
          label={t('notebook.title')}
          tour="notebook.tab"
          value={tab}
          onChange={(id) =>
            void navigate({ to: '/notebook', search: { tab: id === 'closed' ? id : undefined } })
          }
          tabs={[
            { id: 'pending', label: t('notebook.tab.pending'), count: counts?.pending },
            { id: 'closed', label: t('notebook.tab.closed'), count: counts?.closed },
          ]}
        />
        {tab === 'pending' && (
          <S.Order role="group" aria-label={t('notebook.order.label')}>
            {(['due', 'added'] as const).map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={order === id}
                onClick={() => setOrder(id)}
              >
                {t(`notebook.order.${id}`)}
              </button>
            ))}
          </S.Order>
        )}
      </S.Bar>
      {page.isPending ? (
        <PageSpinner />
      ) : !page.data ? (
        <LoadFailed
          error={page.error}
          notFound={t('notebook.empty.pending')}
          onRetry={() => void page.refetch()}
        />
      ) : groups.length === 0 ? (
        <EmptyState
          title={t(`notebook.empty.${tab}`)}
          text={tab === 'pending' ? t('notebook.empty.hint') : undefined}
        />
      ) : (
        groups.map((g) => (
          <section key={g.id} aria-labelledby={`notebook-${g.id}`}>
            <S.GroupTitle id={`notebook-${g.id}`} $late={g.kind === 'late'}>
              {title(g)}
              <span>{g.items.length}</span>
            </S.GroupTitle>
            <S.List>
              {g.items.map((n) => (
                <NoteEntry key={n.id} note={n} today={today} />
              ))}
            </S.List>
          </section>
        ))
      )}
      {page.hasNextPage && (
        <Button disabled={page.isFetchingNextPage} onClick={() => void page.fetchNextPage()}>
          {t('notebook.more')}
        </Button>
      )}
    </S.Page>
  );
}
