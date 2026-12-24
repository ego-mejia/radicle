import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { Spinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import {
  addStarterElements,
  fetchUiCatalog,
  uiKeys,
  type UiCategory,
} from '../../../../services/api/folioUi';
import { spaceKeys } from '../../../../services/api/folioSpaces';
import { VisualFrame } from '../VisualFrame';
import * as S from './style';

type Props = {
  space: string;
  /** What the section's search says. */
  q?: string;
  /** Whether this person can publish Radicle's elements to start with. */
  canStart?: boolean;
};

/** A space's UI elements in a mosaic (RAD-193): each one drawn live, with its name and
 * category. */
export function UiCatalog({ space, q = '', canStart }: Props) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [category, setCategory] = useState<UiCategory | null>(null);
  const text = q.trim();
  const catalog = useQuery({
    queryKey: uiKeys.catalog(space, text),
    queryFn: () => fetchUiCatalog(space, text),
    placeholderData: keepPreviousData,
  });
  if (catalog.isPending) return <Spinner />;
  if (catalog.isError)
    return <EmptyState title={t('folio.ui.error')} text={errorMessage(catalog.error)} />;
  const { items, categories, total } = catalog.data;
  if (!total)
    return text ? (
      <EmptyState title={t('folio.ui.noMatch', { q: text })} text={t('folio.ui.noMatchHint')} />
    ) : (
      <EmptyState
        title={t('folio.ui.empty')}
        text={t('folio.ui.emptyHint')}
        action={canStart ? <StartButton space={space} /> : undefined}
      />
    );
  // A search can leave out the category that was on.
  const on = categories.some((c) => c.value === category) ? category : null;
  const shown = on ? items.filter((e) => e.category === on) : items;
  return (
    <S.Wrap>
      <S.Chips role="group" aria-label={t('folio.ui.filter')}>
        <S.Chip type="button" aria-pressed={!on} onClick={() => setCategory(null)}>
          {t('folio.ui.all')} <small>{total}</small>
        </S.Chip>
        {categories.map((c) => (
          <S.Chip
            key={c.value}
            type="button"
            aria-pressed={on === c.value}
            onClick={() => setCategory(on === c.value ? null : c.value)}
          >
            {t(`folio.ui.categories.${c.value}`)} <small>{c.count}</small>
          </S.Chip>
        ))}
      </S.Chips>
      <S.Grid>
        {shown.map((e) => (
          <li key={e.node.id}>
            <S.Card to={`/folio/p/${e.node.id}-${e.node.slug}`}>
              <S.Stage>
                {e.preview && (
                  <VisualFrame
                    code={e.preview.code}
                    title={e.node.title}
                    description={e.preview.description}
                    thumbnail
                  />
                )}
              </S.Stage>
              <S.Text>
                <b>{e.node.title}</b>
                <small>{t(`folio.ui.categories.${e.category}`)}</small>
              </S.Text>
            </S.Card>
          </li>
        ))}
      </S.Grid>
    </S.Wrap>
  );
}

function StartButton({ space }: { space: string }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const start = useMutation({
    mutationFn: () => addStarterElements(space, i18n.language.startsWith('es') ? 'es' : 'en'),
    onSuccess: async (made) => {
      toast(t('folio.ui.started', { count: made.length }));
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: uiKeys.all }),
        queryClient.invalidateQueries({ queryKey: spaceKeys.overview(space) }),
      ]);
    },
    onError: (error) => toast(errorMessage(error), 'error'),
  });
  return (
    <Button variant="primary" disabled={start.isPending} onClick={() => start.mutate()}>
      {t('folio.ui.start')}
    </Button>
  );
}
