import { addDays } from './groups';

const DAYS: Record<string, number> = {
  domingo: 0, lunes: 1, martes: 2, miércoles: 3, miercoles: 3, jueves: 4, viernes: 5, sábado: 6, sabado: 6,
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
}; // prettier-ignore
const NEAR: Record<string, number> = { hoy: 0, today: 0, mañana: 1, tomorrow: 1 };
const WORDS = [...Object.keys(NEAR), ...Object.keys(DAYS)].join('|');
// The day counts only as the first or the last words, so "la mañana del release" stays text.
const LEAD = 'para el|para|el|on|by|this';
const FIRST = new RegExp(`^(?:(?:${LEAD})\\s+)?(${WORDS})(?=[\\s,:]|$)[\\s,:]*`, 'i');
const LAST = new RegExp(`[\\s,]+(?:(?:${LEAD})\\s+)?(${WORDS})\\s*[.!]?$`, 'i');
const URL_RE = /https:\/\/[^\s<>"]+[^\s<>".,;:)]/g;

export type Quick = { text: string; due_date: string | null; links: string[] };

function dayOf(word: string, today: string): string {
  const key = word.toLowerCase();
  if (key in NEAR) return addDays(today, NEAR[key]!);
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  // "viernes" said on a Friday is the next one.
  return addDays(today, (DAYS[key]! - weekday + 7) % 7 || 7);
}

/** "mañana revisar RAD-171 https://…" → its text, its date and its links. */
export function parseQuick(raw: string, today: string): Quick {
  const links = [...new Set(raw.match(URL_RE) ?? [])];
  let text = raw
    .replace(URL_RE, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
  let due_date: string | null = null;
  for (const re of [FIRST, LAST]) {
    const found = text.match(re);
    const rest = text.replace(re, '').trim();
    if (found && rest) {
      due_date = dayOf(found[1]!, today);
      text = rest;
      break;
    }
  }
  if (!text) return { text: links[0] ?? '', due_date, links };
  return { text: text.charAt(0).toUpperCase() + text.slice(1), due_date, links };
}
