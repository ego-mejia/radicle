import type { TFunction } from 'i18next';
import { fieldsOf, freePort, put, type Block, type Words } from './blocks';
import {
  connect,
  OUT,
  stageOf,
  unique,
  withLimits,
  type Definition,
  type Stage,
} from './definition';
import { GAP_X, NODE_W } from './layout';

/** The flows to start from. */
export const STARTERS = ['blank', 'solve', 'bug', 'review'] as const;
export type Starter = (typeof STARTERS)[number];

const STEPS: Record<Starter, [string, Block][]> = {
  blank: [['first', 'step']],
  solve: [
    ['explain', 'step'],
    ['ideas', 'step'],
    ['evaluate', 'step'],
    ['data', 'step'],
    ['report', 'step'],
    ['choose', 'approval'],
    ['execute', 'step'],
    ['prove', 'approval'],
  ],
  bug: [
    ['reproduce', 'step'],
    ['fix', 'step'],
    ['test', 'repeat'],
    ['close', 'step'],
  ],
  review: [
    ['read', 'step'],
    ['comment', 'review'],
    ['decide', 'approval'],
  ],
};

/** Steps per row in a flow with many of them, and how far apart the rows are. */
const ROW = 4;
const ROW_H = 190;

export type StarterStep = { name: string; block: Block; instructions?: string };

export const starterSteps = (starter: Starter, t: TFunction): StarterStep[] =>
  STEPS[starter].map(([key, block]) => ({
    name: t(`flows.starter.step.${key}.name`),
    block,
    instructions: t(`flows.starter.step.${key}.do`),
  }));

/** Turns the steps of a starter into a flow, one after another. `someone` does them until the
 * person says who. */
export function fromSteps(steps: StarterStep[], w: Words, someone: Partial<Stage>): Definition {
  const [first, ...rest] = steps;
  const empty: Definition = { start: '', stages: [], edges: [] };
  const begin = put(
    empty,
    first!.name,
    { ...someone, instructions: first!.instructions ?? '' },
    {
      x: 0,
      y: 0,
    },
  );
  let d: Definition = { ...begin.definition, start: begin.key };
  let last = begin.key;
  const long = steps.length > ROW + 1;
  for (const [i, step] of rest.entries()) {
    // A long one goes on in the next row, so all of it is in sight.
    const at = long
      ? { x: ((i + 1) % ROW) * (NODE_W + GAP_X), y: Math.floor((i + 1) / ROW) * ROW_H }
      : { x: (i + 1) * (NODE_W + GAP_X), y: 0 };
    const fields = { ...someone, ...fieldsOf(step.block, w) };
    const next = put(d, step.name, { ...fields, instructions: step.instructions ?? '' }, at);
    d = connect(
      next.definition,
      last,
      freePort(next.definition, stageOf(d, last)!) ?? OUT,
      next.key,
      w.option,
    );
    if (step.block === 'repeat') {
      // Back to the stage before it; the way on is the next step's.
      const [, again] = stageOf(d, next.key)!.ports.out;
      d = connect(d, next.key, again!, last, w.option);
    }
    last = next.key;
  }
  return withLimits(d);
}

/** A slug nobody uses yet in the list. */
export const freeSlug = (slug: string, taken: string[]) => unique(slug, taken).replace(' ', '-');
