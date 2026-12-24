import { AREA_COLORS } from '../../../styles/theme';

/** The keys in the URL (`RAD,VG`) that are among `available`, in its order. [] means all. */
export function selectedKeys(param: string | undefined, available: string[]): string[] {
  if (!param) return [];
  const wanted = new Set(param.split(',').map((k) => k.trim().toUpperCase()));
  return available.filter((key) => wanted.has(key));
}

const TONES = Object.values(AREA_COLORS);

/** A color per project, by its place among the projects you can see. RAD-207 lets each
 * project pick its own; until then they take the area colors in turn. */
export function projectTones(available: string[]): Map<string, string> {
  return new Map(available.map((key, i) => [key, TONES[i % TONES.length]!]));
}
