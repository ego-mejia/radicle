import en from '../locales/en';
import es from '../locales/es';

export type Messages = typeof en;
type Keys<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Keys<T[K], `${P}${K}.`>;
}[keyof T & string];
export type MessageKey = Keys<Messages>;

let messages: Messages = en;
let locale = 'en-US';

/** Radicle speaks English and Spanish; Orca's language picks one. */
export function setLocale(tag: string): void {
  const spanish = tag.toLowerCase().startsWith('es');
  locale = spanish ? 'es-MX' : 'en-US';
  messages = spanish ? es : en;
}

/** How numbers and days are written, as in Radicle. */
export const currentLocale = (): string => locale;

export function t(key: MessageKey, values: Record<string, string | number> = {}): string {
  const found = key
    .split('.')
    .reduce<unknown>((at, part) => (at as Record<string, unknown> | undefined)?.[part], messages);
  if (typeof found !== 'string') return key;
  // Texts with a count say both forms: `one | many`.
  const [one = found, many = one] = found.split(' | ');
  const text = values.count === 1 ? one : many;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole));
}
