import { describe, expect, it } from 'vitest';
import { note } from './fixtures';
import { addDays, closedGroups, dueKey, pendingGroups, shortDay } from './groups';
import { localDay } from '../../../lib/format';

const TODAY = '2026-12-22'; // a Tuesday

describe('notebook groups', () => {
  it('puts each due date in its bucket, with this week ending on Sunday', () => {
    expect(dueKey(null, TODAY)).toBe('none');
    expect(dueKey('2026-12-21', TODAY)).toBe('late');
    expect(dueKey(TODAY, TODAY)).toBe('today');
    expect(dueKey('2026-12-27', TODAY)).toBe('week');
    expect(dueKey('2026-12-28', TODAY)).toBe('later');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(localDay(new Date(2026, 11, 22, 23, 59))).toBe(TODAY);
    expect(shortDay('2026-12-25', 'en')).toBe('Fri 25');
    expect(shortDay('2026-12-25', 'es')).toMatch(/^vie 25$/);
  });

  it('groups pending by date with started on top, or by the day they were written', () => {
    const items = [
      note({ text: 'a', due_date: '2026-12-20' }),
      note({ text: 'b', started_at: '2026-12-22T09:00:00Z', due_date: '2026-12-30' }),
      note({ text: 'c' }),
      note({ text: 'd', due_date: TODAY, created_at: '2026-12-22T10:00:00Z' }),
    ];
    const byDue = pendingGroups(items, 'due', TODAY);
    expect(byDue.map((g) => [g.kind, g.items.map((n) => n.text)])).toEqual([
      ['started', ['b']],
      ['late', ['a']],
      ['today', ['d']],
      ['none', ['c']],
    ]);
    const byAdded = pendingGroups(items, 'added', TODAY);
    expect(byAdded.map((g) => [g.day ?? g.kind, g.items.length])).toEqual([
      ['started', 1],
      [localDay('2026-12-22T10:00:00Z'), 1],
      [localDay('2026-12-21T15:00:00Z'), 2],
    ]);
  });

  it('groups closed entries by the day they were validated, newest first', () => {
    const groups = closedGroups([
      note({ text: 'x', closed_at: '2026-12-18T12:00:00Z' }),
      note({ text: 'y', closed_at: '2026-12-21T12:00:00Z' }),
      note({ text: 'z', closed_at: '2026-12-21T13:00:00Z' }),
    ]);
    expect(groups.map((g) => g.items.map((n) => n.text))).toEqual([['y', 'z'], ['x']]);
  });
});
