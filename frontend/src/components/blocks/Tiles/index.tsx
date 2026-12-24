import { useTranslation } from 'react-i18next';
import type { TilesBlock } from '../types';
import * as S from './style';

/** Up to four figures side by side, each with what changed and a hint. */
export function Tiles({ items }: Pick<TilesBlock, 'items'>) {
  const { t } = useTranslation();
  return (
    <S.Grid aria-label={t('blocks.tiles.label')}>
      {items.map((tile, i) => (
        <S.Tile key={i}>
          <S.Label>{tile.label}</S.Label>
          <S.Value $tone={tile.tone ?? 'neutral'}>{tile.value}</S.Value>
          {tile.delta ? <S.Small $tone={tile.tone ?? 'neutral'}>{tile.delta}</S.Small> : null}
          {tile.hint ? <S.Small $tone="neutral">{tile.hint}</S.Small> : null}
        </S.Tile>
      ))}
    </S.Grid>
  );
}
