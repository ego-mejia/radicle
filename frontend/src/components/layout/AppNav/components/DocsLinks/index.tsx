import { useQuery } from '@tanstack/react-query';
import { createLink, useRouterState } from '@tanstack/react-router';
import { Blocks, Inbox, ListChecks, Plus, Rss, Shield, Star } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NewSpaceDialog } from '../../../../../features/folio/components/NewSpaceDialog';
import {
  fetchFolioMe,
  fetchNode,
  fetchSpaces,
  fetchSubmissions,
  folioKeys,
  nodeIdFrom,
} from '../../../../../services/api/folio';
import { fetchMyTasks, taskKeys } from '../../../../../services/api/folioWork';
import * as S from '../../../AppSidebar/style';
import * as L from './style';

const NavLink = createLink(S.NavLink);

/** The space you are in: from the URL in a space, from the page (shared query) while reading. */
function useCurrentSpace(): string | undefined {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const space = /^\/folio\/s\/([^/]+)/.exec(path)?.[1];
  const segment = /^\/folio\/p\/([^/]+)/.exec(path)?.[1];
  const id = segment ? nodeIdFrom(segment) : '';
  const { data: page } = useQuery({
    queryKey: folioKeys.node(id),
    queryFn: () => fetchNode(id),
    enabled: !!id,
  });
  if (space) return decodeURIComponent(space);
  return id ? page?.space : undefined;
}

/** Docs' own places, nested under Docs while you are in it: your feed, tasks, approvals,
 * favorites and the team spaces. It never lists the pages of a space. */
export function DocsLinks() {
  const { t } = useTranslation();
  const [newSpace, setNewSpace] = useState(false);
  const current = useCurrentSpace();
  const { data: folio } = useQuery({ queryKey: folioKeys.me, queryFn: fetchFolioMe });
  const { data: spaces = [] } = useQuery({ queryKey: folioKeys.spaces, queryFn: fetchSpaces });
  const { data: tasks } = useQuery({
    queryKey: taskKeys.list('open'),
    queryFn: () => fetchMyTasks('open'),
    refetchInterval: 60_000,
  });
  const isAdmin = folio?.role === 'admin';
  const { data: pending } = useQuery({
    queryKey: folioKeys.submissions('pending'),
    queryFn: () => fetchSubmissions('pending'),
    enabled: isAdmin,
    refetchInterval: 60_000,
  });
  const dueSoon = (tasks ?? []).filter((x) => x.bucket === 'overdue' || x.bucket === 'today');
  const teamSpaces = spaces.filter((s) => s.kind !== 'personal');

  return (
    <L.Nested>
      <S.Section aria-label={t('nav.docsPlaces')}>
        <NavLink to="/folio/for-you">
          <Rss />
          <span>{t('folio.nav.forYou')}</span>
        </NavLink>
        <NavLink to="/folio/tasks">
          <ListChecks />
          <span>{t('folio.tasks.link')}</span>
          {dueSoon.length > 0 && (
            <L.Count title={t('folio.tasks.dueCount', { count: dueSoon.length })}>
              {dueSoon.length}
            </L.Count>
          )}
        </NavLink>
        {isAdmin && (
          <NavLink to="/folio/approvals">
            <Inbox />
            <span>{t('folio.approvals.link')}</span>
            {!!pending?.length && (
              <L.Count title={t('folio.approvals.pendingCount', { count: pending.length })}>
                {pending.length}
              </L.Count>
            )}
          </NavLink>
        )}
        <NavLink to="/folio/favorites">
          <Star />
          <span>{t('folio.shortcuts.favorites')}</span>
        </NavLink>
        <NavLink to="/folio/kit">
          <Blocks />
          <span>{t('blocks.kit.title')}</span>
        </NavLink>
        {isAdmin && (
          <NavLink to="/folio/admin">
            <Shield />
            <span>{t('folio.nav.admin')}</span>
          </NavLink>
        )}
      </S.Section>

      <S.Section aria-label={t('folio.nav.spaces')}>
        <S.SectionTitle>{t('folio.nav.spaces')}</S.SectionTitle>
        {teamSpaces.map((space) => (
          <NavLink
            key={space.key}
            to="/folio/s/$key"
            params={{ key: space.key }}
            data-status={space.key === current ? 'active' : undefined}
            aria-current={space.key === current ? 'page' : undefined}
          >
            <L.Tile $seed={space.key} aria-hidden>
              {space.icon || space.name.slice(0, 1).toUpperCase()}
            </L.Tile>
            <span>{space.name}</span>
          </NavLink>
        ))}
        {(isAdmin || folio?.role === 'creator') && (
          <L.Action type="button" onClick={() => setNewSpace(true)}>
            <Plus aria-hidden />
            <span>{t('folio.newSpace.button')}</span>
          </L.Action>
        )}
      </S.Section>
      <NewSpaceDialog open={newSpace} onOpenChange={setNewSpace} />
    </L.Nested>
  );
}
