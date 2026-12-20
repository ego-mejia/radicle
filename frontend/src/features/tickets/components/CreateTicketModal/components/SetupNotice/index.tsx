import { Sprout } from 'lucide-react';
import type { ReactNode } from 'react';
import * as S from './style';

type Props = { title: string; text: string; children?: ReactNode };

/** A friendly stop in the ticket form: what is missing and, when you can, how to add it here. */
export function SetupNotice({ title, text, children }: Props) {
  return (
    <S.Notice role="status">
      <S.Icon aria-hidden>
        <Sprout />
      </S.Icon>
      <S.Body>
        <S.Title>{title}</S.Title>
        <S.Text>{text}</S.Text>
        {children}
      </S.Body>
    </S.Notice>
  );
}
