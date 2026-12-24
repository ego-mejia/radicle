import type { Definition } from './definition';

/** JSON with its keys in order, so two copies of a flow compare whatever wrote them. */
const ordered = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(ordered)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.entries(value)
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([k, v]) => [k, ordered(v)]),
        )
      : value;

export const same = (a: Definition | null, b: Definition | null): boolean =>
  a === b || JSON.stringify(ordered(a)) === JSON.stringify(ordered(b));
