import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Canvas, type CanvasHandle } from '../../../../components/canvas/Canvas';
import { curve, type Point } from '../../../../components/canvas/viewport';
import type {
  MilestoneWaves,
  PlannedTicket,
  WaveLink,
} from '../../../../services/api/milestoneWaves';
import { arrows, columnX, layout, waveAt, wayIn, wayOut } from '../../lib/ticketMap';
import { Arrows } from './components/Arrows';
import { MapCard } from './components/MapCard';
import * as S from './style';

export const TICKET_TYPE = 'application/x-radicle-ticket';

type Props = {
  plan: MilestoneWaves;
  /** How many steps the flow has that solves the tickets without one yet. */
  steps: number | null;
  canMove: boolean;
  canLink: boolean;
  onOpen: (ticket: PlannedTicket) => void;
  onMove: (ticket: PlannedTicket, wave: number | null) => void;
  /** A ticket from outside the map, let go on a wave. */
  onDropTicket: (key: string, wave: number) => void;
  onLink: (source: string, target: string) => void;
  onUnlink: (link: WaveLink) => void;
};

type Move = { ticket: PlannedTicket; from: Point; by: Point; moved: boolean };
type Wire = { source: string; to: Point; over: string | null; moved: boolean };

/** The card under the pointer: while it draws, the pointer belongs to where it began. */
const cardAt = (e: React.PointerEvent) =>
  document.elementFromPoint?.(e.clientX, e.clientY)?.closest<HTMLElement>('[data-ticket]')?.dataset
    .ticket ?? null;

/** The tickets of a milestone from above (RAD-199): a column per wave, and an arrow from each
 * one to what waits for it. Drag a card to another wave, or its dot to who has to wait. */
export function TicketMap(props: Props) {
  const { plan, steps, canMove, canLink, onOpen, onMove, onLink } = props;
  const { t } = useTranslation();
  const canvas = useRef<CanvasHandle>(null);
  const [move, setMove] = useState<Move | null>(null);
  const [wire, setWire] = useState<Wire | null>(null);
  // A drag ends in a click too, and that one should not open the ticket.
  const dragged = useRef(false);
  const { spots, columns, height } = useMemo(() => layout(plan), [plan]);
  const lines = useMemo(() => arrows(plan.links, spots), [plan.links, spots]);
  const next = columns.length + 1;

  // Where a ticket lands may be out of sight.
  const landed = useRef<string | null>(null);
  useEffect(() => {
    const spot = landed.current && spots.get(landed.current);
    if (spot) canvas.current?.show(spot);
    landed.current = null;
  }, [spots]);
  const moveOne = (ticket: PlannedTicket, wave: number | null) => {
    landed.current = ticket.key;
    onMove(ticket, wave);
  };

  const grab = (ticket: PlannedTicket, e: React.PointerEvent) => {
    dragged.current = false;
    if (!canMove || e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setMove({ ticket, from: canvas.current!.at(e), by: { x: 0, y: 0 }, moved: false });
  };
  const draw = (ticket: PlannedTicket, e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setWire({ source: ticket.key, to: canvas.current!.at(e), over: null, moved: false });
  };
  // Read from the event, not from the state: a quick drag lets go before it is drawn.
  const moveTo = (m: Move, e: React.PointerEvent): Move => {
    const at = canvas.current!.at(e);
    const by = { x: at.x - m.from.x, y: at.y - m.from.y };
    return { ...m, by, moved: m.moved || Math.hypot(by.x, by.y) > 5 };
  };
  const wireTo = (w: Wire, e: React.PointerEvent): Wire => ({
    ...w,
    to: canvas.current!.at(e),
    over: cardAt(e),
    moved: true,
  });
  const landing = (m: Move) => waveAt(spots.get(m.ticket.key)!.x + m.by.x, next);

  const onPointerMove = (e: React.PointerEvent) => {
    if (move) {
      const now = moveTo(move, e);
      dragged.current = now.moved;
      setMove(now);
    }
    if (wire) setWire(wireTo(wire, e));
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (move) {
      const now = moveTo(move, e);
      const wave = landing(now);
      if (now.moved && wave !== spots.get(now.ticket.key)!.wave) moveOne(now.ticket, wave);
    }
    if (wire) {
      const { source, over } = wireTo(wire, e);
      if (over && over !== source) onLink(source, over);
    }
    setMove(null);
    setWire(null);
  };
  const target = move?.moved ? landing(move) : null;
  const from = wire && spots.get(wire.source);
  const over = wire?.over && wire.over !== wire.source ? spots.get(wire.over) : undefined;

  return (
    <Canvas
      ref={canvas}
      label={t('planning.canvas.board')}
      rects={[...spots.values()].map(({ x, y, w, h, ticket }) => ({
        x,
        y,
        w,
        h,
        id: ticket.key,
        active: ticket.status.category === 'done',
      }))}
      onDrop={(e, at) => {
        const key = e.dataTransfer.getData(TICKET_TYPE);
        if (!canMove || !key) return;
        landed.current = key;
        props.onDropTicket(key, waveAt(at.x, next));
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
          {columns.map((c) => (
            <S.Column key={c.wave} $target={target === c.wave} style={{ left: c.x, height }}>
              <h3>{t('planning.canvas.wave', { wave: c.wave })}</h3>
              {c.current && <S.Now>{t('blocks.waves.current')}</S.Now>}
              {c.count > 0 && <span>{t('planning.doneOf', { done: c.done, total: c.count })}</span>}
            </S.Column>
          ))}
          {move?.moved && (
            <S.Column $target={target === next} $fresh style={{ left: columnX(next), height }}>
              <h3>{t('planning.canvas.newWave', { wave: next })}</h3>
            </S.Column>
          )}
          <Arrows arrows={lines} canLink={canLink} onUnlink={props.onUnlink}>
            {from && wire.moved && (
              <S.Draft d={curve(wayOut(from), over ? wayIn(over) : wire.to)} />
            )}
          </Arrows>
          {[...spots.values()].map((spot) => {
            const { ticket } = spot;
            const mine = move?.moved && move.ticket.key === ticket.key ? move : null;
            return (
              <MapCard
                key={ticket.key}
                spot={mine ? { ...spot, x: spot.x + mine.by.x, y: spot.y + mine.by.y } : spot}
                steps={steps}
                moving={Boolean(mine)}
                target={over?.ticket.key === ticket.key}
                waves={next}
                canMove={canMove}
                canLink={canLink}
                onOpen={() => {
                  if (!dragged.current) onOpen(ticket);
                  dragged.current = false;
                }}
                onGrab={(e) => grab(ticket, e)}
                onWire={(e) => draw(ticket, e)}
                onMove={(wave) => moveOne(ticket, wave)}
              />
            );
          })}
        </div>
      )}
    </Canvas>
  );
}
