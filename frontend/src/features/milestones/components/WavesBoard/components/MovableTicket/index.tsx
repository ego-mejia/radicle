import { useDraggable } from '@dnd-kit/core';
import { Link } from '@tanstack/react-router';
import { GripVertical, MoreHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WaveTicket } from '../../../../../../components/blocks/types';
import { WaveCard } from '../../../../../../components/blocks/Waves/components/WaveCard';
import { IconButton } from '../../../../../../components/ui/Button';
import { Menu } from '../../../../../../components/ui/Menu';
import * as S from './style';

type Props = {
  card: WaveTicket;
  max: number;
  /** Someone put it in this wave; its links did not. */
  moved: boolean;
  canMove: boolean;
  /** Where it can go; `next` is one more wave at the end. */
  waves: number[];
  next: number;
  onMove: (wave: number | null) => void;
};

/** A ticket of a wave that opens on click and moves by its handle or its menu. */
export function MovableTicket({ card, max, moved, canMove, waves, next, onMove }: Props) {
  const { t } = useTranslation();
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: card.key,
    disabled: !canMove,
  });
  const items = waves.map((wave) => ({
    key: String(wave),
    label: t(wave === next ? 'milestones.waves.moveNew' : 'milestones.waves.moveTo', { wave }),
    onSelect: () => onMove(wave),
  }));
  const back = { key: 'links', label: t('milestones.waves.follow'), onSelect: () => onMove(null) };
  return (
    <S.Item
      ref={setNodeRef}
      $dragging={isDragging}
      style={transform ? { transform: `translate(${transform.x}px, ${transform.y}px)` } : undefined}
    >
      <WaveCard
        ticket={card}
        max={max}
        title={
          <Link to="/t/$key" params={{ key: card.key }}>
            {card.title}
          </Link>
        }
        actions={
          canMove && (
            <S.Actions>
              <S.Handle
                type="button"
                {...attributes}
                {...listeners}
                aria-label={t('milestones.waves.drag', { key: card.key })}
              >
                <GripVertical />
              </S.Handle>
              <Menu
                align="end"
                trigger={
                  <IconButton label={t('milestones.waves.move', { key: card.key })}>
                    <MoreHorizontal />
                  </IconButton>
                }
                items={moved ? [...items, { separator: true, key: 'sep' }, back] : items}
              />
            </S.Actions>
          )
        }
      />
      {moved && <S.Moved>{t('milestones.waves.byHand')}</S.Moved>}
    </S.Item>
  );
}
