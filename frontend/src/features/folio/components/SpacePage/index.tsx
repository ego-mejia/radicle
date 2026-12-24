import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { CalendarDays, FilePlus, FolderPlus, PenLine, Radio, Shapes, Table2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { fetchPosts, fetchSpace, fetchTree, folioKeys } from '../../../../services/api/folio';
import { type NewKind, NewNodeDialog } from '../NewNodeDialog';
import { SpaceTree } from '../SpaceTree';
import { StatusBadge } from '../StatusBadge';
import { ArchivedList } from '../ArchivedList';
import { TrashList } from '../TrashList';
import { MyShortcuts } from '../MyShortcuts';
import * as S from './style';

/** Manage › Pages: what to create, the page tree and the blog posts. The space's title,
 * description and settings live in the hero and the other Manage tabs. */
export function SpacePage({ spaceKey }: { spaceKey: string }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [creating, setCreating] = useState<NewKind | null>(null);
  const space = useQuery({
    queryKey: folioKeys.space(spaceKey),
    queryFn: () => fetchSpace(spaceKey),
  });
  const tree = useQuery({ queryKey: folioKeys.tree(spaceKey), queryFn: () => fetchTree(spaceKey) });
  const posts = useQuery({
    queryKey: folioKeys.posts(spaceKey),
    queryFn: () => fetchPosts(spaceKey),
  });

  if (space.isPending) return <PageSpinner />;
  if (space.isError)
    return <EmptyState title={t('folio.space.notFound')} text={errorMessage(space.error)} />;
  const canCreate = space.data.permissions.includes('create');

  return (
    <S.Page>
      {canCreate && (
        <S.Actions>
          <Button variant="primary" onClick={() => setCreating('page')}>
            <FilePlus aria-hidden />
            {t('folio.space.new.page')}
          </Button>
          <Button onClick={() => setCreating('blog_post')}>
            <PenLine aria-hidden />
            {t('folio.space.new.blog_post')}
          </Button>
          <Button onClick={() => setCreating('live_doc')}>
            <Radio aria-hidden />
            {t('folio.space.new.live_doc')}
          </Button>
          <Button onClick={() => setCreating('folder')}>
            <FolderPlus aria-hidden />
            {t('folio.space.new.folder')}
          </Button>
          <Button onClick={() => setCreating('database')}>
            <Table2 aria-hidden />
            {t('folio.space.new.database')}
          </Button>
          <Button onClick={() => setCreating('whiteboard')}>
            <Shapes aria-hidden />
            {t('folio.space.new.whiteboard')}
          </Button>
        </S.Actions>
      )}

      <S.Body>
        <S.Side>
          <MyShortcuts />
          <S.SideLink>
            <Link to="/folio/s/$key/calendar" params={{ key: spaceKey }}>
              <CalendarDays aria-hidden />
              {t('folio.calendar.title')}
            </Link>
          </S.SideLink>
          <S.SideTitle>{t('folio.space.pages')}</S.SideTitle>
          {tree.data ? (
            <SpaceTree space={spaceKey} items={tree.data} canMove={canCreate} />
          ) : (
            <PageSpinner />
          )}
          <ArchivedList space={spaceKey} canRestore={canCreate} />
          <TrashList space={spaceKey} />
        </S.Side>
        <S.Main>
          <S.SectionTitle>{t('folio.space.posts')}</S.SectionTitle>
          {posts.data && posts.data.length === 0 && <S.Muted>{t('folio.space.noPosts')}</S.Muted>}
          <S.Posts>
            {posts.data?.map((post) => (
              <li key={post.id}>
                <Link to="/folio/p/$page" params={{ page: `${post.id}-${post.slug}` }}>
                  {post.icon && <span aria-hidden>{post.icon}</span>}
                  {post.title}
                  <StatusBadge status={post.status} />
                </Link>
              </li>
            ))}
          </S.Posts>
        </S.Main>
      </S.Body>

      {creating && (
        <NewNodeDialog
          space={spaceKey}
          kind={creating}
          open
          onOpenChange={(open) => !open && setCreating(null)}
        />
      )}
    </S.Page>
  );
}
