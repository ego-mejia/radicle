import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { useTranslation } from 'react-i18next';
import type { WavesBlock } from '../../../../components/blocks/types';
import { largest } from '../../../../components/blocks/Waves/sizes';
import type { MilestoneWaves } from '../../../../services/api/milestoneWaves';
import { useMoveWave } from '../../hooks/useMoveWave';
import { BoardWave, EmptyWave } from './components/BoardWave';
import { MovableTicket } from './components/MovableTicket';
import * as S from './style';

type Props = { plan: MilestoneWaves; block: WavesBlock; canMove: boolean };

/** The milestone's waves: drag a ticket to another one, or use its menu. */
export function WavesBoard({ plan, block, canMove }: Props) {
  const { t } = useTranslation();
  const move = useMoveWave();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );
  const tickets = new Map(
    plan.waves.flatMap((w) => w.tickets.map((ticket) => [ticket.key, ticket])),
  );
  const numbers = plan.waves.map((w) => w.wave);
  const next = Math.max(...numbers, 0) + 1;
  // A move can leave an empty wave in the middle: it shows, so the numbers don't jump.
  const all = Array.from({ length: next - 1 }, (_, i) => i + 1);
  const max = largest(block.waves);

  function onDragEnd({ active, over }: DragEndEvent) {
    const ticket = tickets.get(String(active.id));
    const wave = over?.data.current?.wave as number | undefined;
    if (!ticket || !wave || plan.waves.find((w) => w.wave === wave)?.tickets.includes(ticket))
      return;
    move.mutate({ ticket, wave });
  }

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      {canMove && <S.Hint>{t('milestones.waves.hint')}</S.Hint>}
      <S.Columns aria-label={t('blocks.waves.label')} aria-busy={move.isPending}>
        {all.map((wave) => {
          const column = block.waves[numbers.indexOf(wave)];
          if (!column) return <EmptyWave key={wave} number={wave} />;
          return (
            <BoardWave key={wave} number={wave} column={column}>
              {column.tickets.map((card) => {
                const ticket = tickets.get(card.key)!;
                return (
                  <MovableTicket
                    key={card.key}
                    card={card}
                    max={max}
                    moved={ticket.moved}
                    canMove={canMove && !move.isPending}
                    waves={[...all.filter((n) => n !== wave), next]}
                    next={next}
                    onMove={(to) => move.mutate({ ticket, wave: to })}
                  />
                );
              })}
            </BoardWave>
          );
        })}
        {canMove && <EmptyWave number={next} isNew />}
      </S.Columns>
    </DndContext>
  );
}
