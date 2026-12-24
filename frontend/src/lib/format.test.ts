import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { formatDay, isOverdue, localDay } from './format';

// 9:41 pm in Mexico City on the 23rd; in UTC it is already the 24th.
const EVENING = '2026-12-24T03:41:00Z';

describe('days on this calendar', () => {
  const zone = process.env.TZ;
  beforeEach(() => void (process.env.TZ = 'America/Mexico_City'));
  afterEach(() => {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  });

  it('reads the day of a moment where you are', () => {
    expect(localDay(EVENING)).toBe('2026-12-23');
    expect(formatDay(EVENING)).toBe('Dec 23, 2026');
    expect(formatDay(null)).toBe('');
  });

  it('does not call overdue what is due today', () => {
    const now = new Date(EVENING);
    expect(isOverdue('2026-12-23', now)).toBe(false);
    expect(isOverdue('2026-12-22', now)).toBe(true);
    expect(isOverdue(null, now)).toBe(false);
  });
});
