import type { NoteBlock } from '../types';
import * as S from './style';

/** A short remark in a box: information, good news or a warning. */
export function Note({ tone = 'info', text }: Omit<NoteBlock, 'type'>) {
  return (
    <S.Box $tone={tone} role={tone === 'warn' ? 'alert' : 'note'}>
      {text}
    </S.Box>
  );
}
