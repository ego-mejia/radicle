import { useQuery } from '@tanstack/react-query';
import { Link, Navigate } from '@tanstack/react-router';
import { BarChart3, Glasses, History, MessageSquare, PenLine } from 'lucide-react';
import { lazy, Suspense, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../../../components/ui/Avatar';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useMe } from '../../../../hooks/useMe';
import { formatDay } from '../../../../lib/format';
import { ApiError } from '../../../../services/api/client';
import { fetchUiElement, uiKeys } from '../../../../services/api/folioUi';
import { useCitedSection } from '../../hooks/useCitedSection';
import { useCommentHighlights } from '../../hooks/useCommentHighlights';
import { useComments } from '../../hooks/useComments';
import { useFocusMode } from '../../hooks/useFocusMode';
import { CommentsPanel } from '../CommentsPanel';
import { DatabasePage } from '../DatabasePage';
import { ActionItemTickets } from '../ActionItemTickets';
import { BuildSpecTickets } from '../BuildSpecTickets';
import { DocContent } from '../DocContent';
import { ExportMenu } from '../ExportMenu';
import { headingsOf, readingMinutes } from '../DocContent/anchors';
import { FocusReader } from '../FocusReader';
import { GlossaryTooltips } from '../GlossaryTooltips';
import { MarginComments } from '../MarginComments';
import { NodeMenu } from '../NodeMenu';
import { PageMeta } from '../PageMeta';
import { PageQuality } from '../PageQuality';
import { StalePageSuggestion } from '../StalePageSuggestion';
import { PageSocial } from '../PageSocial';
import { PagePager } from '../PagePager';
import { PageToc } from '../PageToc';
import { CoverArt } from '../CoverArt';
import { SelectionComment } from '../SelectionComment';
import { UiElementAside } from '../UiElementAside';
import { UiElementView } from '../UiElementView';
import * as S from './style';
import { usePage } from '../../hooks/usePage';
import { usePageView } from '../../hooks/usePageView';
import { SECTIONS, sectionFor } from '../../sections';

// Charts load only when someone opens a page's analytics.
const PageAnalytics = lazy(() =>
  import('../PageAnalytics').then((m) => ({ default: m.PageAnalytics })),
);
// With Yjs and Excalidraw, whiteboards load only when one is opened.
const WhiteboardPage = lazy(() =>
  import('../WhiteboardPage').then((m) => ({ default: m.WhiteboardPage })),
);

/** Reading a page in the magazine view: cover, title, lead, byline, content and index. */
export function ReadPage({ nodeId }: { nodeId: string }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const page = usePage(nodeId);
  const me = useMe();
  const [focus, setFocus] = useFocusMode(me.handle);
  const [comments, setComments] = useState(false);
  const [stats, setStats] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const discussion = useComments(nodeId);
  useCommentHighlights(content, discussion.threads.data, [page.content, focus]);
  useCitedSection(content, [page.content, focus]);
  const { node } = page;
  usePageView(node.data?.id, node.data?.version != null);
  // A published UI element has its own view, read from the same page (RAD-193).
  const isElement =
    node.data?.version != null && !page.isDraft && page.metadata?.doc_type === 'ui-element';
  const element = useQuery({
    queryKey: [...uiKeys.element(nodeId), node.data?.version],
    queryFn: () => fetchUiElement(nodeId),
    enabled: isElement,
  });

  if (node.isPending) return <PageSpinner />;
  const kept = node.error instanceof ApiError ? node.error.problem.merged_into : undefined;
  if (kept) return <Navigate to="/folio/p/$page" params={{ page: kept }} replace />;
  if (node.isError)
    return <EmptyState title={t('folio.reader.unavailable')} text={errorMessage(node.error)} />;
  // A live doc is always open for writing: those who can edit go straight in.
  if (node.data.kind === 'live_doc' && page.canEdit)
    return (
      <Navigate
        to="/folio/p/$page/edit"
        params={{ page: `${node.data.id}-${node.data.slug}` }}
        replace
      />
    );
  if (node.data.kind === 'database')
    return <DatabasePage node={node.data} spaceName={page.space?.name} />;
  if (node.data.kind === 'whiteboard')
    return (
      <Suspense fallback={<PageSpinner />}>
        <WhiteboardPage node={node.data} spaceName={page.space?.name} />
      </Suspense>
    );
  if ((page.isDraft && page.draft.isPending) || (isElement && element.isPending))
    return <PageSpinner />;
  if (page.isDraft && page.draft.isError)
    return (
      <EmptyState title={t('folio.reader.notPublished')} text={errorMessage(page.draft.error)} />
    );

  const n = node.data;
  const meta = page.metadata ?? {};
  const section = sectionFor(meta.doc_type);
  const owner = meta.owner ? String(meta.owner) : null;
  const description = meta.description ? String(meta.description) : '';
  const params = { page: `${n.id}-${n.slug}` };
  const canComment = !!page.space?.permissions.includes('comment');
  // The page owner and space admins see its analytics (Folio 5.9).
  const seesStats =
    n.version != null && (owner === me.handle || !!page.space?.permissions.includes('admin'));

  if (focus)
    return (
      <ActionItemTickets nodeId={n.id} container={content}>
        <FocusReader
          title={n.title}
          kicker={[meta.doc_type, page.space?.name].filter(Boolean).join(' · ')}
          description={description}
          content={page.content}
          childPages={page.children}
          onExit={() => setFocus(false)}
          contentRef={content}
          margin={
            <>
              <GlossaryTooltips container={content} version={[page.content, focus]} />
              <MarginComments nodeId={n.id} canComment={canComment} />
              <SelectionComment
                container={content}
                mentions={discussion.mentions}
                onComment={
                  canComment
                    ? (anchor, body) => discussion.add.mutateAsync({ body, anchor })
                    : undefined
                }
                ticketNode={{ id: n.id }}
              />
            </>
          }
        />
      </ActionItemTickets>
    );

  return (
    <S.Page>
      <S.Bar>
        <S.Crumbs aria-label={t('folio.reader.path')}>
          <Link to="/folio/s/$key" params={{ key: n.space }}>
            {page.space?.name ?? n.space}
          </Link>
          {section && (
            <span>
              <span aria-hidden>/</span>
              <Link
                to={`/folio/s/$key/${SECTIONS[section].path}` as '/folio/s/$key/specs'}
                params={{ key: n.space }}
              >
                {t(`folio.sections.${section}.label`)}
              </Link>
            </span>
          )}
          {n.breadcrumbs.map((b) => (
            <span key={b.id}>
              <span aria-hidden>/</span>
              <Link to="/folio/p/$page" params={{ page: `${b.id}-${b.slug}` }}>
                {b.title}
              </Link>
            </span>
          ))}
          <span>
            <span aria-hidden>/</span>
            <strong aria-current="page">{n.title}</strong>
          </span>
        </S.Crumbs>
        <S.Actions>
          <button type="button" aria-pressed={comments} onClick={() => setComments(!comments)}>
            <MessageSquare aria-hidden />
            {t('folio.comments.title')}
          </button>
          <button type="button" onClick={() => setFocus(true)}>
            <Glasses aria-hidden />
            {t('folio.reader.focus.enter')}
          </button>
          {seesStats && (
            <button type="button" onClick={() => setStats(true)}>
              <BarChart3 aria-hidden />
              {t('folio.analytics.open')}
            </button>
          )}
          {page.canEdit && n.version != null && (
            <Link to="/folio/p/$page/history" params={params}>
              <History aria-hidden />
              {t('folio.reader.history')}
            </Link>
          )}
          {page.canEdit && meta.doc_type === 'build-spec' && <BuildSpecTickets nodeId={n.id} />}
          {page.canEdit && (
            <Link to="/folio/p/$page/edit" params={params}>
              <PenLine aria-hidden />
              {t('folio.reader.edit')}
            </Link>
          )}
          {n.version != null && page.space?.permissions.includes('export') && (
            <ExportMenu target={{ node: n.id }} />
          )}
          {n.can_edit && <NodeMenu node={n} />}
        </S.Actions>
      </S.Bar>

      {stats && (
        <Suspense fallback={null}>
          <PageAnalytics nodeId={n.id} open={stats} onOpenChange={setStats} />
        </Suspense>
      )}

      {n.cover && (
        <S.Cover>
          <CoverArt cover={n.cover} />
        </S.Cover>
      )}

      <S.Layout>
        <S.Article>
          {page.isDraft && <S.DraftNote role="note">{t('folio.reader.draftNote')}</S.DraftNote>}
          {!page.isDraft && <StalePageSuggestion node={n} />}
          {element.data ? (
            <S.Tag>{t(`folio.ui.categories.${element.data.category}`)}</S.Tag>
          ) : meta.doc_type ? (
            <S.Tag>{String(meta.doc_type)}</S.Tag>
          ) : null}
          <S.Title>
            {n.icon && <span aria-hidden>{n.icon} </span>}
            {n.title}
          </S.Title>
          {description && <S.Lead>{description}</S.Lead>}
          <S.Byline>
            {owner && <Avatar handle={owner} size={36} />}
            <span>
              {owner && <strong>@{owner}</strong>}
              {n.published_at && <> · {formatDay(n.published_at)}</>}
              {' · '}
              {t('folio.reader.minutes', { count: readingMinutes(page.content) })}
              {page.author && page.author !== owner && (
                <> · {t('folio.reader.publishedBy', { handle: page.author })}</>
              )}
            </span>
          </S.Byline>
          {n.version != null && <PageSocial nodeId={n.id} title={n.title} space={n.space} />}
          <div ref={content}>
            <ActionItemTickets nodeId={n.id} container={content}>
              {element.data ? (
                <UiElementView element={element.data} />
              ) : (
                <DocContent doc={page.content} childPages={page.children} size="large" />
              )}
            </ActionItemTickets>
          </div>
          <GlossaryTooltips container={content} version={page.content} />
          <PagePager space={n.space} nodeId={n.id} />
          <SelectionComment
            container={content}
            mentions={discussion.mentions}
            onComment={
              canComment
                ? async (anchor, body) => {
                    await discussion.add.mutateAsync({ body, anchor });
                    setComments(true);
                  }
                : undefined
            }
            ticketNode={{ id: n.id }}
          />
        </S.Article>
        <S.Aside>
          {comments && (
            <CommentsPanel
              nodeId={n.id}
              canComment={!!page.space?.permissions.includes('comment')}
            />
          )}
          {element.data ? (
            <UiElementAside element={element.data} />
          ) : (
            <PageToc headings={headingsOf(page.content)} />
          )}
          <PageMeta metadata={page.metadata} status={n.status} version={n.version} />
          <PageQuality
            node={n}
            canManage={owner === me.handle || !!page.space?.permissions.includes('admin')}
          />
        </S.Aside>
      </S.Layout>
    </S.Page>
  );
}
