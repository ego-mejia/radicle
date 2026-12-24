import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { FileText, Newspaper, Radio, Shapes, Table2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { relativeTime } from '../../../../lib/format';
import {
  type FolioDoc,
  fetchSpaces,
  folioKeys,
  nodePath,
  queryDocs,
} from '../../../../services/api/folio';
import { StatusBadge } from '../../components/StatusBadge';
import * as S from './style';

/** Every kind a reader opens; folders only group pages. */
export const RECENT_RQL =
  'kind IN (page, live_doc, database, whiteboard, blog_post) ORDER BY updated DESC';
const RECENT_LIMIT = 15;

const ICON = {
  page: FileText,
  folder: FileText,
  blog_post: Newspaper,
  live_doc: Radio,
  database: Table2,
  whiteboard: Shapes,
} as const;

/** Docs' home (RAD-158): the projects at a glance, then the docs that changed last, in a
 * table. It replaced the published block layout, which read like a blog. */
export function FolioHomeView() {
  const { t } = useTranslation();
  const spaces = useQuery({ queryKey: folioKeys.spaces, queryFn: fetchSpaces });
  const recent = useQuery({
    queryKey: ['folio', 'recent-docs'],
    queryFn: () => queryDocs(RECENT_RQL, RECENT_LIMIT),
  });
  if (!spaces.data || !recent.data) return <PageSpinner />;
  const projects = spaces.data.filter((s) => s.kind !== 'personal');
  const names = new Map(spaces.data.map((s) => [s.key, s.name]));
  const docs = recent.data.items;

  return (
    <S.Wrap>
      <S.Top>
        <S.Heading>{t('nav.docs')}</S.Heading>
        <S.Sub>{t('folio.home.projectsCount', { count: projects.length })}</S.Sub>
      </S.Top>

      <section aria-labelledby="docs-projects" data-tour="docs.spaces">
        <S.H2 id="docs-projects">{t('folio.home.projects')}</S.H2>
        {projects.length === 0 ? (
          <S.Empty>{t('folio.home.noProjects')}</S.Empty>
        ) : (
          <S.Projects>
            {projects.map((space) => (
              <li key={space.key}>
                <S.Project to={`/folio/s/${space.key}`}>
                  <S.Tile $seed={space.key} aria-hidden>
                    {space.icon || space.name.slice(0, 1).toUpperCase()}
                  </S.Tile>
                  <span>
                    <b>{space.name}</b>
                    {space.description && <small>{space.description}</small>}
                  </span>
                </S.Project>
              </li>
            ))}
          </S.Projects>
        )}
      </section>

      <section aria-labelledby="docs-recent" data-tour="docs.recent">
        <S.H2 id="docs-recent">{t('folio.home.recent')}</S.H2>
        {docs.length === 0 ? (
          <EmptyState
            plant="seed"
            title={t('folio.home.emptyTitle')}
            text={t('folio.home.noDocs')}
          />
        ) : (
          <S.TableWrap>
            <S.Table>
              <thead>
                <tr>
                  <th>{t('folio.home.cols.page')}</th>
                  <th>{t('folio.home.cols.project')}</th>
                  <th>{t('folio.home.cols.status')}</th>
                  <th>{t('folio.home.cols.updated')}</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((doc) => (
                  <Row key={doc.id} doc={doc} project={names.get(doc.space) ?? doc.space} />
                ))}
              </tbody>
            </S.Table>
          </S.TableWrap>
        )}
      </section>
    </S.Wrap>
  );
}

function Row({ doc, project }: { doc: FolioDoc; project: string }) {
  const Icon = ICON[doc.kind] ?? FileText;
  return (
    <tr>
      <td>
        <Link to={nodePath(doc)}>
          <Icon aria-hidden />
          {doc.title}
        </Link>
      </td>
      <td>
        <S.Space>
          <S.Tile $seed={doc.space} $small aria-hidden>
            {project.slice(0, 1).toUpperCase()}
          </S.Tile>
          {project}
        </S.Space>
      </td>
      <td>
        <StatusBadge status={doc.status} always />
      </td>
      <td>
        <time dateTime={doc.updated_at}>{relativeTime(doc.updated_at)}</time>
      </td>
    </tr>
  );
}
