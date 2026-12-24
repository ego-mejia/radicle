import type { StageChange } from '../../../services/api/flowRuns';
import type { Stage } from './definition';
import { same } from './same';

const FIELDS = ['agent', 'skills', 'instructions'] as const;

/** What really changed in each step, to send only that. */
export function changesOf(
  stages: Stage[],
  patches: Record<string, Partial<Stage>>,
): Record<string, StageChange> {
  const out: Record<string, StageChange> = {};
  for (const stage of stages) {
    const patch = patches[stage.key] ?? {};
    const changed = FIELDS.filter((f) => f in patch && !same(patch[f], stage[f]));
    if (changed.length)
      out[stage.key] = Object.fromEntries(changed.map((f) => [f, patch[f]])) as StageChange;
  }
  return out;
}
