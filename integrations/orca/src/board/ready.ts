import type { Milestone, Waves } from '../protocol';
import { pickMilestone } from '../panel/waves';
import { ask } from '../ui/page';
import { projectOnScreen } from '../views/branches';
import { addView, sameSource, type Source, type View } from './model';

/** A whole board at once: what someone would keep to follow the work in progress. */

/** The unfinished ticket that the most tickets wait for; between two, the one under way. */
export function mostBlocking({ waves }: Waves): string | null {
  const open = waves.flatMap((w) => w.tickets).filter((t) => t.status.category !== 'done');
  const [first] = open
    .map(({ key, status }) => ({
      key,
      active: Number(status.category === 'in_progress'),
      waiting: open.filter((t) => t.waitsFor.includes(key)).length,
    }))
    .filter(({ waiting }) => waiting > 0)
    .sort((a, b) => b.waiting - a.waiting || b.active - a.active);
  return first?.key ?? null;
}

/** What a board needs to follow the milestone someone is in, or the busiest one. */
export async function readySources(
  project: string | null,
  chosen: string | null,
): Promise<Source[]> {
  const [all, branches] = await Promise.all([
    ask('milestones.list', { project }),
    ask('branches.list'),
  ]);
  const milestone = all.ok ? pickMilestone(all.data, chosen, projectOnScreen(branches)) : undefined;
  if (!milestone) return readyBoard(undefined, undefined);
  const waves = await ask('milestone.waves', { project: milestone.project, name: milestone.name });
  return readyBoard(milestone, waves.ok ? waves.data : undefined);
}

export function readyBoard(milestone: Milestone | undefined, waves: Waves | undefined): Source[] {
  const of = milestone && { project: milestone.project, milestone: milestone.name };
  const ticket = waves && mostBlocking(waves);
  return [
    ...(of ? [{ kind: 'waves', ...of } as const] : []),
    ...(ticket ? [{ kind: 'map', ticket } as const] : []),
    { kind: 'branches' },
    ...(of ? [{ kind: 'load', ...of } as const] : []),
    { kind: 'projects' },
  ];
}

/** Adds the ones that are missing, on top and in their order. The first one stays pinned. */
export function fill(views: View[], sources: Source[]): View[] {
  const missing = sources.filter((source) => !views.some((v) => sameSource(v.source, source)));
  const filled = missing.reduceRight((all, source) => addView(all, source), views);
  const pinned = views.some((view) => view.pinned) ? undefined : missing[0];
  return filled.map((view) =>
    pinned && sameSource(view.source, pinned) ? { ...view, pinned: true } : view,
  );
}
