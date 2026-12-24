import type { ReactNode } from 'react';
import * as S from './style';

type Props<T extends string> = {
  label: string;
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
};

/** A few options side by side, one at a time. */
export function Segmented<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <S.Group role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </S.Group>
  );
}
