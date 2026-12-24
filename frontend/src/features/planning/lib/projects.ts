import { AREA_COLORS } from '../../../styles/theme';

export type PlanningTab = 'roadmap' | 'table' | 'milestones' | 'sprints' | 'canvas';
export const PLANNING_TABS: PlanningTab[] = ['roadmap', 'table', 'milestones', 'sprints', 'canvas'];

/** The tab in the URL, or the first one. */
export function planningTab(value: string | undefined): PlanningTab {
  return PLANNING_TABS.find((tab) => tab === value) ?? PLANNING_TABS[0]!;
}

/** The keys in the URL (`RAD,VG`) that are among `available`, in its order. [] means all. */
export function selectedKeys(param: string | undefined, available: string[]): string[] {
  if (!param) return [];
  const wanted = new Set(param.split(',').map((k) => k.trim().toUpperCase()));
  return available.filter((key) => wanted.has(key));
}

/**
 * The URL value after a click on a project chip, or on Todos (`key` null). From Todos a click
 * picks that one project; then each click adds or removes it. None left, or every one, is Todos.
 */
export function toggleKey(
  current: string[],
  key: string | null,
  available: string[],
): string | undefined {
  if (key === null) return undefined;
  const next = current.includes(key) ? current.filter((k) => k !== key) : [...current, key];
  const ordered = available.filter((k) => next.includes(k));
  if (ordered.length === 0 || ordered.length === available.length) return undefined;
  return ordered.join(',');
}

const TONES = Object.values(AREA_COLORS);

/** A color per project, by its place among the projects you can see. RAD-207 lets each
 * project pick its own; until then they take the area colors in turn. */
export function projectTones(available: string[]): Map<string, string> {
  return new Map(available.map((key, i) => [key, TONES[i % TONES.length]!]));
}
