import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChartData } from '../types';
import type { ChartKind } from './components/ChartView';
import * as S from './style';

export type { ChartKind };

const ChartView = lazy(() => import('./components/ChartView'));

type Props = {
  kind: ChartKind;
  title?: string | null;
  data: ChartData | null;
  stacked?: boolean;
  goal?: number | null;
  /** What to say when there is nothing to draw. */
  empty?: string;
};

/** A chart block (Folio 3.4, kit block since RAD-177): bars, lines, area or pie from a
 * table of numbers, with a switch to read the same numbers as a table. */
export function ChartBlock({ kind, title, data, stacked, goal, empty }: Props) {
  const { t } = useTranslation();
  const [asTable, setAsTable] = useState(false);
  if (!data || data.length < 2) return <S.Empty>{empty ?? t('blocks.chart.empty')}</S.Empty>;

  const table = (
    <S.Table>
      <thead>
        <tr>
          {(data[0] ?? []).map((h, i) => (
            <th key={i}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.slice(1).map((row, r) => (
          <tr key={r}>
            {row.map((cell, i) => (
              <td key={i}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </S.Table>
  );

  return (
    <S.Figure>
      <S.Head>
        {title ? <figcaption>{title}</figcaption> : <span />}
        <S.Toggle type="button" aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>
          {asTable ? t('blocks.chart.showChart') : t('blocks.chart.showTable')}
        </S.Toggle>
      </S.Head>
      {asTable ? (
        table
      ) : (
        <div role="img" aria-label={title || t('blocks.chart.label')}>
          <Suspense fallback={table}>
            <ChartView kind={kind} data={data} stacked={stacked} goal={goal} />
          </Suspense>
        </div>
      )}
    </S.Figure>
  );
}
