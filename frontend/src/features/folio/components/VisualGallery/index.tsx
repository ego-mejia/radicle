import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { Spinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import {
  fetchVisuals,
  visualKeys,
  type FoundVisual,
  type VisualKind,
} from '../../../../services/api/folioVisuals';
import { hitTarget } from '../Snippet/hitTarget';
import * as S from './style';
import { VisualPicture } from './components/VisualPicture';

type Props = {
  /** What it shows, in the person's words; the newest ones without it. */
  q?: string;
  space?: string;
  project?: string;
};

/** The diagrams, images, charts and SVGs of Docs as a gallery (RAD-204): each one drawn, with
 * its description, and a click away from its page. */
export function VisualGallery({ q = '', space, project }: Props) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [kind, setKind] = useState<VisualKind>();
  const text = q.trim();
  const filters = { space, project, kind };
  const visuals = useQuery({
    queryKey: visualKeys.list(text, filters),
    queryFn: () => fetchVisuals(text, filters),
    placeholderData: keepPreviousData,
  });
  if (visuals.isPending) return <Spinner />;
  if (visuals.isError)
    return <EmptyState title={t('folio.visuals.error')} text={errorMessage(visuals.error)} />;
  const { items, kinds } = visuals.data;
  const total = kinds.reduce((n, k) => n + k.count, 0);
  if (!total)
    return text ? (
      <EmptyState
        title={t('folio.visuals.noMatch', { q: text })}
        text={t('folio.visuals.noMatchHint')}
      />
    ) : (
      <EmptyState title={t('folio.visuals.empty')} text={t('folio.visuals.emptyHint')} />
    );
  return (
    <S.Wrap>
      <S.Chips role="group" aria-label={t('folio.visuals.filter')}>
        <S.Chip type="button" aria-pressed={!kind} onClick={() => setKind(undefined)}>
          {t('folio.visuals.all')} <small>{total}</small>
        </S.Chip>
        {kinds.map((k) => (
          <S.Chip
            key={k.value}
            type="button"
            aria-pressed={kind === k.value}
            onClick={() => setKind(kind === k.value ? undefined : k.value)}
          >
            {t(`blocks.visuals.kinds.${k.value}`)} <small>{k.count}</small>
          </S.Chip>
        ))}
      </S.Chips>
      <S.Grid aria-label={t('folio.visuals.label')}>
        {items.map((v) => (
          <Card key={v.id} visual={v} />
        ))}
      </S.Grid>
      {!kind && total > items.length && (
        <S.More>{t('folio.visuals.more', { shown: items.length, total })}</S.More>
      )}
    </S.Wrap>
  );
}

function Card({ visual: v }: { visual: FoundVisual }) {
  const { t } = useTranslation();
  const { page, hash } = hitTarget(v.url);
  const facts = [v.project, v.page === v.title ? null : v.page].filter(Boolean);
  return (
    <li>
      <S.Card to="/folio/p/$page" params={{ page }} hash={hash}>
        <S.Stage>
          <VisualPicture visual={v} />
        </S.Stage>
        <S.Text>
          <b>{v.title}</b>
          <S.Says>{v.description}</S.Says>
          <S.Meta>
            <S.Kind>{t(`blocks.visuals.kinds.${v.kind}`)}</S.Kind>
            {v.similarity !== null && (
              <span title={t('blocks.visuals.similarity')}>
                {t('blocks.visuals.alike', { score: v.similarity.toFixed(2) })}
              </span>
            )}
            {facts.length > 0 && <S.Where>{facts.join(' · ')}</S.Where>}
          </S.Meta>
        </S.Text>
      </S.Card>
    </li>
  );
}
