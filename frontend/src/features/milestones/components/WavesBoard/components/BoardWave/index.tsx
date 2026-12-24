import { useDroppable } from '@dnd-kit/core';
import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Wave } from '../../../../../../components/blocks/types';
import { WaveHead } from '../../../../../../components/blocks/Waves/components/WaveHead';
import * as S from './style';

type Props = { number: number; column: Wave; children: ReactNode };

/** A wave where a ticket can be dropped. */
export function BoardWave({ number, column, children }: Props) {
  const { setNodeRef, isOver } = useDroppable({ id: `wave:${number}`, data: { wave: number } });
  return (
    <S.Column
      ref={setNodeRef}
      $current={column.current}
      $over={isOver}
      aria-current={column.current ? 'step' : undefined}
    >
      <WaveHead wave={column} />
      <S.Tickets aria-label={column.label}>{children}</S.Tickets>
    </S.Column>
  );
}

type EmptyProps = { number: number; isNew?: boolean };

/** A wave with no tickets: one a move left empty, or a new one at the end. */
export function EmptyWave({ number, isNew = false }: EmptyProps) {
  const { t } = useTranslation();
  const { setNodeRef, isOver } = useDroppable({ id: `wave:${number}`, data: { wave: number } });
  return (
    <S.Empty ref={setNodeRef} $over={isOver}>
      {isNew && <Plus aria-hidden />}
      {t(isNew ? 'milestones.waves.dropNew' : 'milestones.waves.empty', { wave: number })}
    </S.Empty>
  );
}
