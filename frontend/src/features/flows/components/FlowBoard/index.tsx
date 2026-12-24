import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Canvas, type CanvasHandle } from '../../../../components/canvas/Canvas';
import type { Point } from '../../../../components/canvas/viewport';
import type { Agent } from '../../../../services/api/agents';
import type { FlowCause } from '../../../../services/api/flowRuns';
import type { FlowTrigger } from '../../../../services/api/flowTriggers';
import type { Skill } from '../../../../services/api/skills';
import { isBlock, type Block } from '../../lib/blocks';
import type { Problem } from '../../lib/check';
import { patchStage, stageOf, waysOut, type Definition, type Stage } from '../../lib/definition';
import { HEAD, NODE_W, nodeHeight, nodeRect, START_W, startAt } from '../../lib/layout';
import type { Progress } from '../../lib/progress';
import { FlowNode } from '../FlowNode';
import { BLOCK_TYPE } from '../Palette';
import { StartNode } from '../StartNode';
import { Wires } from './components/Wires';

/** A step, a connection or what starts the flow. */
export type Selection = { stage: string } | { edge: number } | { start: true } | null;
const MANUAL: FlowCause = {
  kind: 'manual',
  every: null,
  at: null,
  repo: null,
  branch: null,
  number: null,
  url: null,
};

type Props = {
  definition: Definition;
  agents: Agent[];
  skills: Skill[];
  problems: Problem[];
  selection: Selection;
  readOnly: boolean;
  /** What starts it, or what started this run (RAD-197). */
  cause?: FlowCause | FlowTrigger;
  /** Where a ticket is in it (RAD-201). */
  progress?: Progress;
  onSelect: (s: Selection) => void;
  onChange: (change: (d: Definition) => Definition, typing?: string) => void;
  onConnect: (from: string, port: string, to: string) => void;
  /** A way out let go on the empty board, or pressed: a new step there. */
  onExtend: (from: string, port: string, at?: Point) => void;
  onDropBlock: (block: Block, at: Point) => void;
  onRemove: (s: Selection) => void;
};

type Move = { key: string; from: Point; by: Point; moved: boolean };
type Wire = { from: string; port: string; to: Point; over: string | null; moved: boolean };

/** About how tall the fields of an open node are. */
const FIELDS = 270;

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -20, y: 0 },
  ArrowRight: { x: 20, y: 0 },
  ArrowUp: { x: 0, y: -20 },
  ArrowDown: { x: 0, y: 20 },
};
const plus = (a: Point, b: Point) => ({ x: Math.round(a.x + b.x), y: Math.round(a.y + b.y) });

/** The node under the pointer: while it draws, the pointer belongs to where it began. */
const nodeAt = (e: React.PointerEvent) =>
  document.elementFromPoint?.(e.clientX, e.clientY)?.closest<HTMLElement>('[data-node]')?.dataset
    .node ?? null;

/** The flow drawn on the board: nodes to move, open and join by dragging. */
export function FlowBoard(props: Props) {
  const { definition, agents, skills, problems, selection, readOnly, onSelect, onChange } = props;
  const { t } = useTranslation();
  const canvas = useRef<CanvasHandle>(null);
  const [move, setMove] = useState<Move | null>(null);
  const [wire, setWire] = useState<Wire | null>(null);
  // A drag ends in a click too, and that one should not open the node.
  const dragged = useRef(false);

  const shown: Definition =
    move?.moved && stageOf(definition, move.key)
      ? patchStage(definition, move.key, {
          position: plus(stageOf(definition, move.key)!.position, move.by),
        })
      : definition;
  const selected = selection && 'stage' in selection ? selection.stage : null;
  const first = stageOf(shown, shown.start);
  const starting = Boolean(selection && 'start' in selection);
  const cause = props.cause ?? MANUAL;

  // A step just opened or added may be out of sight.
  const latest = useRef(definition);
  latest.current = definition;
  useEffect(() => {
    const stage = stageOf(latest.current, selected);
    if (stage) canvas.current?.show({ ...nodeRect(stage), h: nodeHeight(stage) + FIELDS });
  }, [selected]);
  // Nor may the step a ticket has just reached.
  const now = Object.entries(props.progress?.looks ?? {}).find(([, look]) => look !== 'done')?.[0];
  useEffect(() => {
    const stage = stageOf(latest.current, now ?? null);
    if (stage) canvas.current?.show(nodeRect(stage));
  }, [now]);

  const grab = (s: Stage, e: React.PointerEvent) => {
    dragged.current = false;
    if (readOnly || e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setMove({ key: s.key, from: canvas.current!.at(e), by: { x: 0, y: 0 }, moved: false });
  };
  const draw = (s: Stage, port: string, e: React.PointerEvent) => {
    if (readOnly || e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setWire({ from: s.key, port, to: canvas.current!.at(e), over: null, moved: false });
  };
  // Read from the event, not from the state: a quick drag lets go before it is drawn.
  const moveTo = (m: Move, e: React.PointerEvent): Move => {
    const at = canvas.current!.at(e);
    const by = { x: at.x - m.from.x, y: at.y - m.from.y };
    return { ...m, by, moved: m.moved || Math.hypot(by.x, by.y) > 4 };
  };
  const wireTo = (w: Wire, e: React.PointerEvent): Wire => {
    const to = canvas.current!.at(e);
    // Until it moves, its start stays put, so a slow first pixel still counts.
    if (!w.moved && Math.hypot(to.x - w.to.x, to.y - w.to.y) <= 4) return w;
    return { ...w, to, over: nodeAt(e), moved: true };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (move) {
      const next = moveTo(move, e);
      dragged.current = next.moved;
      setMove(next);
    }
    if (wire) setWire(wireTo(wire, e));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (move) {
      const { key, by, moved } = moveTo(move, e);
      dragged.current = moved;
      if (moved)
        onChange((d) => patchStage(d, key, { position: plus(stageOf(d, key)!.position, by) }));
    }
    if (wire) {
      const { from, port, to, over, moved } = wireTo(wire, e);
      if (!moved) props.onExtend(from, port);
      else if (!over)
        props.onExtend(from, port, { x: Math.round(to.x), y: Math.round(to.y - HEAD / 2) });
      else if (over !== from) props.onConnect(from, port, over);
    }
    setMove(null);
    setWire(null);
  };

  const onKeyDown = (s: Stage, e: React.KeyboardEvent) => {
    const by = ARROWS[e.key];
    if (e.key === 'Escape') onSelect(null);
    if (readOnly) return;
    if (by) {
      e.preventDefault();
      onChange((d) => patchStage(d, s.key, { position: plus(s.position, by) }), `move-${s.key}`);
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      props.onRemove({ stage: s.key });
    }
  };

  return (
    <Canvas
      ref={canvas}
      label={t('flows.board')}
      rects={[
        ...(first
          ? [{ ...startAt(first), w: START_W, h: HEAD, id: '', active: Boolean(props.progress) }]
          : []),
        ...shown.stages.map((s) => ({
          ...nodeRect(s),
          id: s.key,
          active: s.key === selected || props.progress?.looks[s.key] === 'done',
        })),
      ]}
      onBackground={() => onSelect(null)}
      onDrop={(e, at) => {
        const block = e.dataTransfer.getData(BLOCK_TYPE);
        if (!readOnly && isBlock(block))
          props.onDropBlock(block, {
            x: Math.round(at.x - NODE_W / 2),
            y: Math.round(at.y - HEAD / 2),
          });
      }}
    >
      {() => (
        <div
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            setMove(null);
            setWire(null);
          }}
        >
          <Wires
            definition={shown}
            selected={selection && 'edge' in selection ? selection.edge : null}
            drawing={wire?.moved ? wire : null}
            passed={props.progress?.passed}
            onSelect={(edge) => onSelect({ edge })}
            onRemove={(edge) => !readOnly && props.onRemove({ edge })}
          />
          {first && (
            <StartNode
              at={startAt(first)}
              cause={cause}
              selected={starting}
              passed={Boolean(props.progress)}
              wrong={'problem' in cause && Boolean(cause.problem)}
              onSelect={
                props.progress ? undefined : () => onSelect(starting ? null : { start: true })
              }
            />
          )}
          {shown.stages.map((s) => (
            <FlowNode
              key={s.key}
              stage={s}
              agents={agents}
              skills={skills}
              end={s.ports.out.length < 2 && !waysOut(definition, s.key).length}
              selected={s.key === selected}
              target={wire?.over === s.key && wire.from !== s.key}
              wrong={problems.some((p) => p.stage === s.key)}
              used={waysOut(definition, s.key).map((e) => e.port)}
              readOnly={readOnly}
              look={props.progress?.looks[s.key]}
              onSelect={() => {
                if (!dragged.current) onSelect(s.key === selected ? null : { stage: s.key });
                dragged.current = false;
              }}
              onGrab={(e) => grab(s, e)}
              onKeyDown={(e) => onKeyDown(s, e)}
              onWire={(port, e) => draw(s, port, e)}
              onExtend={(port) => props.onExtend(s.key, port)}
              onPatch={(patch, typing) => onChange((d) => patchStage(d, s.key, patch), typing)}
            />
          ))}
        </div>
      )}
    </Canvas>
  );
}
