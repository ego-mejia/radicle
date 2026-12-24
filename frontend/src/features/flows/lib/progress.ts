import type { Tone } from '../../../components/ui/Badge/style';
import type { FlowStep } from '../../../services/api/flowRuns';

/** How a step shows on the board while a ticket runs the flow. */
export type Look = 'ready' | 'running' | 'approval' | 'review' | 'asking' | 'done';
export type Progress = {
  looks: Record<string, Look>;
  /** The connections it went through, as `from>to`. */
  passed: Set<string>;
};

export const STEP_TONE: Record<string, Tone> = {
  done: 'accent',
  running: 'accent',
  asking: 'warning',
  review: 'warning',
  approval: 'warning',
  returned: 'danger',
};

export const waits = (look: Look | undefined) =>
  look === 'approval' || look === 'review' || look === 'asking';

/** The way the run took. Going back to a step undoes what came after it: that work is done
 * again, so it is not green anymore. */
export function progressOf(run: { steps: Pick<FlowStep, 'stage' | 'status'>[] }): Progress {
  const path: { stage: string; look: Look }[] = [];
  for (const { stage, status } of run.steps) {
    if (status === 'returned' || status === 'cancelled') continue;
    const before = path.findIndex((p) => p.stage === stage);
    if (before >= 0) path.length = before;
    path.push({ stage, look: status });
  }
  return {
    looks: Object.fromEntries(path.map((p) => [p.stage, p.look])),
    passed: new Set(path.slice(1).map((p, i) => `${path[i]!.stage}>${p.stage}`)),
  };
}
