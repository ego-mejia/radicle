import { useTranslation } from 'react-i18next';
import type { BarlistBlock } from '../types';
import * as S from './style';

/** A ranking: one row per item, its bar as long as its share of the largest, with a thin line
 * up to the most it could reach. */
export function Barlist({ items, unit }: Pick<BarlistBlock, 'items' | 'unit'>) {
  const { t } = useTranslation();
  const max = Math.max(...items.map((item) => Math.max(item.value, item.most ?? 0)), 1);
  const sorted = [...items].sort((a, b) => b.value - a.value);
  return (
    <S.List aria-label={t('blocks.barlist.label')}>
      {sorted.map((item, i) => (
        <S.Row key={i} title={item.note ?? undefined}>
          <S.Label>{item.label}</S.Label>
          <S.Track aria-hidden>
            {item.most ? <S.Most style={{ width: `${(item.most / max) * 100}%` }} /> : null}
            <S.Fill style={{ width: `${(Math.max(item.value, 0) / max) * 100}%` }} />
          </S.Track>
          <S.Value>
            {item.value}
            {unit ? ` ${unit}` : ''}
            {item.most ? <S.UpTo> {t('blocks.barlist.upTo', { most: item.most })}</S.UpTo> : null}
          </S.Value>
          {item.note ? <S.Note>{item.note}</S.Note> : null}
        </S.Row>
      ))}
    </S.List>
  );
}
