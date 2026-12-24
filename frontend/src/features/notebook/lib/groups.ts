import type { Note, NotebookOrder } from '../../../services/api/notebook';

export type DueKey = 'late' | 'today' | 'week' | 'later' | 'none';
export type Group = { id: string; kind: 'started' | DueKey | 'day'; day?: string; items: Note[] };

const DUE_ORDER: DueKey[] = ['late', 'today', 'week', 'later', 'none'];

/** YYYY-MM-DD of a moment, in this browser's time zone. */
export function localDay(at: Date | string = new Date()): string {
  const d = typeof at === 'string' ? new Date(at) : at;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + n)).toISOString().slice(0, 10);
}

/** Days left until Sunday, counting today (Monday-first weeks). */
function untilSunday(day: string): number {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return weekday === 0 ? 0 : 7 - weekday;
}

/** The Monday after `day`. */
export function nextMonday(day: string): string {
  return addDays(day, untilSunday(day) + 1);
}

export function dueKey(due: string | null, today: string): DueKey {
  if (!due) return 'none';
  if (due < today) return 'late';
  if (due === today) return 'today';
  return due <= addDays(today, untilSunday(today)) ? 'week' : 'later';
}

function byDay(items: Note[], dayOf: (n: Note) => string): Group[] {
  const days = [...new Set(items.map(dayOf))].sort().reverse();
  return days.map((day) => ({
    id: `day-${day}`,
    kind: 'day',
    day,
    items: items.filter((n) => dayOf(n) === day),
  }));
}

/** Pending by due date (started on top) or by the day each was written. */
export function pendingGroups(items: Note[], order: NotebookOrder, today: string): Group[] {
  const started = items.filter((n) => n.started_at);
  const rest = items.filter((n) => !n.started_at);
  const groups: Group[] = started.length
    ? [{ id: 'started', kind: 'started', items: started }]
    : [];
  if (order === 'added') return [...groups, ...byDay(rest, (n) => localDay(n.created_at))];
  for (const key of DUE_ORDER) {
    const bucket = rest.filter((n) => dueKey(n.due_date, today) === key);
    if (bucket.length) groups.push({ id: key, kind: key, items: bucket });
  }
  return groups;
}

/** Closed, by the day each was validated, newest first. */
export function closedGroups(items: Note[]): Group[] {
  return byDay(items, (n) => localDay(n.closed_at ?? n.updated_at));
}

/** "Tue 22" or "mar 22" for a YYYY-MM-DD day, without time zone shifts. */
export function shortDay(day: string, lang: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  const locale = lang.startsWith('es') ? 'es-MX' : 'en-US';
  const weekday = date.toLocaleDateString(locale, { weekday: 'short', timeZone: 'UTC' });
  return `${weekday.replace('.', '')} ${date.getUTCDate()}`;
}
