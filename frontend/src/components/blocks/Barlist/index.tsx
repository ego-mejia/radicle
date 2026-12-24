import { useTranslation } from 'react-i18next';
import type { BarlistBlock } from '../types';
import * as S from './style';

/** A ranking: one row per item, its bar as long as its share of the largest. */
export function Barlist({ items, unit }: Pick<BarlistBlock, 'items' | 'unit'>) {
  const { t } = useTranslation();
  const max = Math.max(...items.map((item) => item.value), 1);
  const sorted = [...items].sort((a, b) => b.value - a.value);
  return (
    <S.List aria-label={t('blocks.barlist.label')}>
      {sorted.map((item, i) => (
        <S.Row key={i} title={item.note}>
          <S.Label>{item.label}</S.Label>
          <S.Track aria-hidden>
            <S.Fill style={{ width: `${(Math.max(item.value, 0) / max) * 100}%` }} />
          </S.Track>
          <S.Value>
            {item.value}
            {unit ? ` ${unit}` : ''}
          </S.Value>
          {item.note ? <S.Note>{item.note}</S.Note> : null}
        </S.Row>
      ))}
    </S.List>
  );
}
