import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TableBlock } from '../types';
import * as S from './style';

type Cell = number | string | null | undefined;
type Order = { key: string; desc: boolean } | null;

/** Numbers by value, text alphabetically, empty cells always last. */
function compare(a: Cell, b: Cell): number {
  if (a == null || a === '') return b == null || b === '' ? 0 : 1;
  if (b == null || b === '') return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b));
}

/** A table of rows the reader sorts by any column; it starts sorted by `sort`, largest first. */
export function DataTable({ columns, rows, sort }: Pick<TableBlock, 'columns' | 'rows' | 'sort'>) {
  const { t } = useTranslation();
  const [order, setOrder] = useState<Order>(sort ? { key: sort, desc: true } : null);
  const sorted = order
    ? [...rows].sort((a, b) => {
        const by = compare(a[order.key], b[order.key]);
        const empty = a[order.key] == null || b[order.key] == null;
        return order.desc && !empty ? -by : by;
      })
    : rows;
  const toggle = (key: string) =>
    setOrder(order?.key === key ? { key, desc: !order.desc } : { key, desc: true });

  return (
    <S.Scroll>
      <S.Table>
        <thead>
          <tr>
            {columns.map((c) => (
              <S.Th
                key={c.key}
                $align={c.align ?? 'left'}
                aria-sort={
                  order?.key === c.key ? (order.desc ? 'descending' : 'ascending') : undefined
                }
              >
                <S.Sort
                  type="button"
                  onClick={() => toggle(c.key)}
                  aria-label={t('blocks.table.sortBy', { column: c.label })}
                >
                  {c.label}
                  {order?.key === c.key ? (order.desc ? ' ↓' : ' ↑') : null}
                </S.Sort>
              </S.Th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((row, r) => (
            <tr key={r}>
              {columns.map((c) => (
                <S.Td key={c.key} $align={c.align ?? 'left'}>
                  {row[c.key] ?? ''}
                </S.Td>
              ))}
            </tr>
          ))}
        </tbody>
      </S.Table>
    </S.Scroll>
  );
}
