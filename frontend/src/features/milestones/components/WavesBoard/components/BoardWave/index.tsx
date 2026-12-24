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

/** Dropping here opens one more wave at the end. */
export function NewWave({ number }: { number: number }) {
  const { t } = useTranslation();
  const { setNodeRef, isOver } = useDroppable({ id: `wave:${number}`, data: { wave: number } });
  return (
    <S.New ref={setNodeRef} $over={isOver}>
      <Plus aria-hidden />
      {t('milestones.waves.dropNew', { wave: number })}
    </S.New>
  );
}
