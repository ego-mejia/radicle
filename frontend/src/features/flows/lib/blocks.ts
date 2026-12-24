import type { Point } from '../../../components/canvas/viewport';
import {
  connect,
  LOOPS,
  newStage,
  patchEdge,
  patchStage,
  stageOf,
  waysOut,
  withLimits,
  type Definition,
  type Stage,
} from './definition';
import { GAP_X, nodeHeight, NODE_W } from './layout';

/** What the palette offers. All of them are stages; they start with other fields. */
export const BLOCKS = ['step', 'review', 'approval', 'condition', 'repeat'] as const;
export type Block = (typeof BLOCKS)[number];
export const isBlock = (x: string): x is Block => (BLOCKS as readonly string[]).includes(x);

/** The names new stages and ways out get, in the person's language. */
export type Words = Record<Block | 'yes' | 'no' | 'ready' | 'again' | 'option', string>;

type Added = { definition: Definition; key: string };

export function fieldsOf(block: Block, w: Words): Partial<Stage> {
  if (block === 'review') return { gate: 'agent' };
  if (block === 'approval') return { gate: 'human' };
  if (block === 'condition') return { ports: { in: ['in'], out: [w.yes, w.no] } };
  if (block === 'repeat') return { ports: { in: ['in'], out: [w.ready, w.again] } };
  return {};
}

const who = (s?: Stage): Partial<Stage> => (s ? { agent: s.agent, role: s.role } : {});

export function put(d: Definition, name: string, fields: Partial<Stage>, position: Point): Added {
  const stage = newStage(d, name, { ...fields, position });
  return { definition: { ...d, stages: [...d.stages, stage] }, key: stage.key };
}

/** A block dropped on the board, loose until someone connects it. */
export function dropBlock(d: Definition, block: Block, w: Words, at: Point, like?: Stage): Added {
  return put(d, w[block], { ...who(like), ...fieldsOf(block, w) }, at);
}

/** Moves everything from `x` on to the right, to make room. */
function shift(d: Definition, x: number): Definition {
  const by = NODE_W + GAP_X;
  const moved = (s: Stage) =>
    s.position.x >= x ? { ...s, position: { ...s.position, x: s.position.x + by } } : s;
  return { ...d, stages: d.stages.map(moved) };
}

/** The first way out of a stage that goes nowhere yet. */
export const freePort = (d: Definition, s: Stage) =>
  s.ports.out.find((p) => !waysOut(d, s.key).some((e) => e.port === p));

/** A block right after a stage: on its free way out, or between it and the next one. A
 * condition and a repeat come with where each way goes, so the flow stays whole. */
export function addAfter(d: Definition, block: Block, w: Words, after: string): Added {
  const from = stageOf(d, after)!;
  const x = from.position.x + NODE_W + GAP_X;
  const free = freePort(d, from);
  const between = free ? -1 : d.edges.findIndex((e) => e.from === after);
  const next = between < 0 ? null : d.edges[between]!.to;
  const row = free ? from.ports.out.indexOf(free) : 0;
  const y = from.position.y + row * (nodeHeight(from) + 32);
  const room = next && stageOf(d, next)!.position.x < x + NODE_W ? shift(d, x) : d;
  const added = dropBlock(room, block, w, clear(room, { x, y }), from);
  const { key } = added;
  let out = added.definition;
  out =
    between < 0
      ? connect(out, after, free!, key, w.option)
      : patchEdge(out, between, { to: key, max_loops: null });

  const ports = stageOf(out, key)!.ports.out;
  if (next) out = connect(out, key, ports[0]!, next, w.option);
  if (block === 'repeat') {
    out = connect(out, key, ports[1]!, after, w.option);
    out = {
      ...out,
      edges: out.edges.map((e) =>
        e.from === key && e.to === after ? { ...e, max_loops: LOOPS } : e,
      ),
    };
  }
  if (block === 'condition' || block === 'repeat') {
    const open = ports.filter((p) => !out.edges.some((e) => e.from === key && e.port === p));
    for (const port of open) out = extend(out, key, port, w).definition;
  }
  return { definition: withLimits(out), key };
}

/** A plain stage at the end of a way out: `at`, or beside it. */
export function extend(d: Definition, from: string, port: string, w: Words, at?: Point): Added {
  const stage = stageOf(d, from)!;
  const beside = {
    x: stage.position.x + NODE_W + GAP_X,
    y: stage.position.y + stage.ports.out.indexOf(port) * 122,
  };
  const added = dropBlock(d, 'step', w, at ?? clear(d, beside), stage);
  return { ...added, definition: connect(added.definition, from, port, added.key, w.option) };
}

/** The first place from `at` down where a node covers no other. */
function clear(d: Definition, at: Point): Point {
  const covers = (p: Point) =>
    d.stages.some(
      (s) =>
        Math.abs(s.position.x - p.x) < NODE_W &&
        p.y < s.position.y + nodeHeight(s) + 16 &&
        s.position.y < p.y + 132,
    );
  let y = at.y;
  while (covers({ x: at.x, y })) y += 40;
  return { x: at.x, y };
}

export function duplicate(d: Definition, key: string): Added {
  const s = stageOf(d, key)!;
  const at = clear(d, { x: s.position.x + 24, y: s.position.y + nodeHeight(s) });
  const added = put(d, s.name, {}, at);
  const own = stageOf(added.definition, added.key)!;
  return {
    ...added,
    definition: patchStage(added.definition, own.key, {
      ...s,
      key: own.key,
      name: own.name,
      position: at,
    }),
  };
}
