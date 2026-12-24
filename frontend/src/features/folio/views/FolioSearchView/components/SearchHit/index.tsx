import { createLink } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../../../components/ui/Badge';
import type { FolioHit } from '../../../../../../services/api/folio';
import { recordSearchClick } from '../../../../../../services/api/folioAnalytics';
import { Snippet } from '../../../../components/Snippet';
import { hitTarget } from '../../../../components/Snippet/hitTarget';
import { StatusBadge } from '../../../../components/StatusBadge';
import * as S from './style';

const TitleLink = createLink(S.Title);

/** One search result: where it is, its best section, the matching words and why it matched,
 * with how close it is in meaning in semantic mode. Opening it tells analytics which result
 * the search led to. */
type Props = { hit: FolioHit; searchId?: string | null; similarity?: boolean };

export function SearchHit({ hit, searchId, similarity = false }: Props) {
  const { t } = useTranslation();
  const { page, hash } = hitTarget(hit.url);
  return (
    <S.Item>
      <S.Path>{[hit.space, ...hit.section].join(' › ')}</S.Path>
      <TitleLink
        to="/folio/p/$page"
        params={{ page }}
        hash={hash}
        onClick={() => {
          if (searchId) recordSearchClick(searchId, hit.node_id).catch(() => undefined);
        }}
      >
        {hit.title}
      </TitleLink>
      <S.Snippet>
        <Snippet text={hit.snippet || hit.description} />
      </S.Snippet>
      <S.Tags>
        <StatusBadge status={hit.status} />
        {hit.doc_type && <Badge mono>{hit.doc_type}</Badge>}
        {hit.matched_by.map((m) => (
          <Badge key={m} tone="accent">
            {t(`folio.searchPage.matchedBy.${m}`)}
          </Badge>
        ))}
        {similarity && (
          <Badge mono title={t('folio.searchPage.similarityHelp')}>
            {t('folio.searchPage.similarity', { score: hit.score.toFixed(2) })}
          </Badge>
        )}
      </S.Tags>
    </S.Item>
  );
}
