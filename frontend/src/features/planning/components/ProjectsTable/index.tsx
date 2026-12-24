import { useTranslation } from 'react-i18next';
import { Avatar } from '../../../../components/ui/Avatar';
import { Badge } from '../../../../components/ui/Badge';
import { formatDate } from '../../../../lib/format';
import type { PlanRow } from '../../../../services/api/planningViews';
import type { Column, Lead } from '../../lib/table';
import { DateCell } from './components/DateCell';
import { LeadCell } from './components/LeadCell';
import type { Tones } from '../../lib/projects';
import * as S from './style';

export type RowChange = { start?: string | null; end?: string | null; lead?: string | null };
/** What a row needs to be drawn; a public link sends less than a view. */
export type TableRow = Pick<PlanRow, 'project_key' | 'project_name' | 'start' | 'end'> & {
  lead: Lead | string | null;
  typed?: PlanRow['typed'];
  percent: number | null;
  state: PlanRow['state'] | null;
  next_milestone: string | null;
  next_date: string | null;
};

type Props = {
  rows: TableRow[];
  columns: Column[];
  tones?: Tones;
  /** Who can lead a project; with it, dates and leads can be changed. */
  people?: Lead[];
  onChange?: (key: string, change: RowChange) => void;
};

/** A row per project: lead, dates, progress, state and next milestone (RAD-188). */
export function ProjectsTable({ rows, columns, tones, people, onChange }: Props) {
  const { t } = useTranslation();
  const cell = (row: TableRow, column: Column) => {
    const edit = onChange && ((change: RowChange) => onChange(row.project_key, change));
    switch (column) {
      case 'lead':
        if (typeof row.lead === 'string') return row.lead;
        if (edit)
          return (
            <LeadCell
              project={row.project_name}
              lead={row.lead}
              people={people ?? []}
              onChange={(lead) => edit({ lead })}
            />
          );
        return row.lead ? (
          <S.Person>
            <Avatar handle={row.lead.handle} name={row.lead.display_name} kind={row.lead.kind} />
            {row.lead.display_name}
          </S.Person>
        ) : (
          <S.Muted>{t('planning.table.noLead')}</S.Muted>
        );
      case 'start':
      case 'end':
        return (
          <DateCell
            label={t(`planning.table.edit.${column}`, { project: row.project_name })}
            value={row[column]}
            typed={row.typed?.includes(column) ?? true}
            onChange={edit && ((day) => edit({ [column]: day }))}
          />
        );
      case 'progress': {
        const percent = Math.round(row.percent ?? 0);
        return (
          <S.Progress>
            <S.Bar
              role="progressbar"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={row.project_name}
            >
              <S.Fill $percent={percent} />
            </S.Bar>
            {percent}%
          </S.Progress>
        );
      }
      case 'state':
        if (!row.state) return null;
        return (
          <Badge
            tone={
              row.state === 'at_risk'
                ? 'warning'
                : row.state === 'on_track' || row.state === 'done'
                  ? 'accent'
                  : 'neutral'
            }
          >
            {t(`planning.table.state.${row.state}`)}
          </Badge>
        );
      case 'next':
        if (!row.next_milestone) return <S.Muted>{t('planning.table.noNext')}</S.Muted>;
        return (
          <>
            {row.next_milestone}
            {row.next_date && <S.Day>{formatDate(row.next_date)}</S.Day>}
          </>
        );
    }
  };
  return (
    <S.Scroll>
      <S.Table>
        <thead>
          <tr>
            <th>{t('planning.project')}</th>
            {columns.map((c) => (
              <th key={c}>{t(`planning.table.column.${c}`)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.project_key}>
              <td>
                <S.Project>
                  <S.Dot $tone={tones?.get(row.project_key)} aria-hidden />
                  <b>{row.project_name}</b>
                  <S.Key>{row.project_key}</S.Key>
                </S.Project>
              </td>
              {columns.map((c) => (
                <td key={c}>{cell(row, c)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </S.Table>
    </S.Scroll>
  );
}
