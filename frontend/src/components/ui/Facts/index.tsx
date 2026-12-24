import type { ReactNode } from 'react';
import * as S from './style';

export type Fact = { value: ReactNode; label: ReactNode };

/** A few numbers that matter, each with what it means under it. */
export function Facts({ items }: { items: Fact[] }) {
  return (
    <S.List>
      {items.map((f, i) => (
        <li key={i}>
          <b>{f.value}</b>
          <span>{f.label}</span>
        </li>
      ))}
    </S.List>
  );
}
