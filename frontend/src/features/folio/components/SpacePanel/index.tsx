import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../../../components/ui/Avatar';
import { type FolioDoc, queryDocs } from '../../../../services/api/folio';
import { fetchSpaceOverview, spaceKeys } from '../../../../services/api/folioSpaces';
import { StatusBadge } from '../StatusBadge';
import * as S from './style';

/** What each tile counts and in what order pages that need attention are listed. */
const ATTENTION = [
  { key: 'review', status: 'in_review', rql: 'status = in_review' },
  { key: 'outdated', status: 'outdated', rql: 'status = outdated' },
  { key: 'draft', status: 'draft', rql: 'status = draft' },
] as const;
const GROUPS = [
  ...ATTENTION,
  { key: 'published', status: 'published', rql: 'status IN (published, verified)' },
] as const;
type AttentionStatus = (typeof ATTENTION)[number]['status'];
const LIMIT = 100;

type Owner = { owner?: string };

function useGroup(space: string, rql: string) {
  return useQuery({
    queryKey: ['folio', 'panel', space, rql],
    queryFn: () => queryDocs(`space = ${space} AND ${rql} ORDER BY updated DESC`, LIMIT),
  });
}

/** A space's health board (ADR 0047, Docs Panel B): what waits for approval, what is out of
 * date, what is still a draft, and who writes here. */
export function SpacePanel({ space }: { space: string }) {
  const { t, i18n } = useTranslation();
  const groups = [
    useGroup(space, GROUPS[0].rql),
    useGroup(space, GROUPS[1].rql),
    useGroup(space, GROUPS[2].rql),
    useGroup(space, GROUPS[3].rql),
  ];
  const overview = useQuery({
    queryKey: spaceKeys.overview(space),
    queryFn: () => fetchSpaceOverview(space),
  });
  const date = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short' });
  const count = (i: number) => {
    const data = groups[i]?.data;
    if (!data) return '–';
    return data.next_cursor ? `${data.items.length}+` : String(data.items.length);
  };
  const attention: { doc: FolioDoc; status: AttentionStatus }[] = ATTENTION.flatMap((g, i) =>
    (groups[i]?.data?.items ?? []).map((doc) => ({ doc, status: g.status })),
  );
  const loaded = groups.slice(0, 3).every((g) => g.data);
  const writers = (overview.data?.participants ?? []).filter((p) => p.role !== 'reader');

  return (
    <S.Panel aria-label={t('folio.panel.label')}>
      <S.Kpis>
        {GROUPS.map((g, i) => (
          <S.Kpi key={g.key} $hot={g.key === 'review' && count(i) !== '0'}>
            <b>{count(i)}</b>
            <span>{t(`folio.panel.kpi.${g.key}`)}</span>
          </S.Kpi>
        ))}
      </S.Kpis>

      <S.Grid>
        <section>
          <S.H2>{t('folio.panel.attention')}</S.H2>
          {!loaded ? null : attention.length === 0 ? (
            <S.AllGood>{t('folio.panel.allGood')}</S.AllGood>
          ) : (
            <S.TableWrap>
              <S.Table>
                <thead>
                  <tr>
                    <th>{t('folio.panel.cols.page')}</th>
                    <th>{t('folio.panel.cols.status')}</th>
                    <th>{t('folio.panel.cols.why')}</th>
                    <th>{t('folio.panel.cols.owner')}</th>
                    <th>{t('folio.panel.cols.updated')}</th>
                    <th aria-label={t('folio.panel.cols.action')} />
                  </tr>
                </thead>
                <tbody>
                  {attention.map(({ doc, status }) => {
                    const owner = ((doc.metadata ?? {}) as Owner).owner;
                    const to = `/folio/p/${doc.id}-${doc.slug}`;
                    return (
                      <tr key={doc.id}>
                        <td>
                          <Link to={to}>{doc.title}</Link>
                        </td>
                        <td>
                          <StatusBadge status={status} always />
                        </td>
                        <td>{t(`folio.panel.why.${status}`)}</td>
                        <td>{owner ?? '—'}</td>
                        <td>{date.format(new Date(doc.updated_at))}</td>
                        <td>
                          <S.Action to={to}>
                            {t(status === 'in_review' ? 'folio.panel.review' : 'folio.panel.open')}
                          </S.Action>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </S.Table>
            </S.TableWrap>
          )}
        </section>

        <aside>
          <S.H2>{t('folio.panel.writers')}</S.H2>
          {writers.length === 0 ? (
            <S.Muted>{t('folio.panel.noWriters')}</S.Muted>
          ) : (
            <S.Writers>
              {writers.map((p) => (
                <li key={p.handle}>
                  <Avatar
                    handle={p.handle}
                    name={p.name}
                    kind={p.kind === 'agent' ? 'agent' : 'human'}
                    size={24}
                  />
                  <b>{p.name}</b>
                  <S.Muted>{t(`folio.spaceHome.people.role.${p.role}`)}</S.Muted>
                </li>
              ))}
            </S.Writers>
          )}
        </aside>
      </S.Grid>
    </S.Panel>
  );
}
