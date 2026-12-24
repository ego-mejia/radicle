import type { TFunction } from 'i18next';
import { formatDate } from '../../../lib/format';
import type { PlanView } from '../../../services/api/planningViews';

/** The table as text, with its header: dates as people read them, or as a spreadsheet does. */
export function cells(view: PlanView, t: TFunction, as: 'text' | 'data'): string[][] {
  const day = (iso: string | null) => (as === 'data' ? (iso ?? '') : formatDate(iso) || '–');
  const header = [
    t('planning.project'),
    ...view.columns.map((c) => t(`planning.table.column.${c}`)),
  ];
  const rows = view.rows.map((r) => {
    const value = {
      lead: r.lead?.display_name ?? '',
      start: day(r.start),
      end: day(r.end),
      progress: `${Math.round(r.percent)}%`,
      state: t(`planning.table.state.${r.state}`),
      next: r.next_milestone ?? '',
    };
    return [r.project_name, ...view.columns.map((c) => value[c])];
  });
  return [header, ...rows];
}

/** RFC 4180, with the mark Excel needs to read accents. A cell that starts like a formula
 * gets an apostrophe, so a spreadsheet never runs it. */
export function toCsv(table: string[][]): string {
  const cell = (raw: string) => {
    const text = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return `\uFEFF${table.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}

/** Hands a file to the browser. Characters a file name can't have become dashes. */
export function saveFile(blob: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name.replace(/[\\/:*?"<>|]+/g, '-');
  link.click();
  URL.revokeObjectURL(link.href);
}
