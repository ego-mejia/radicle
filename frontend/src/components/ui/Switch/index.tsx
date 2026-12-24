import * as S from './style';

type Props = {
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
  /** What it turns on; it is the switch's accessible name. */
  children: React.ReactNode;
};

/** Something that is on or off, and changes at once. */
export function Switch({ checked, disabled, onChange, children }: Props) {
  return (
    <S.Label>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{children}</span>
    </S.Label>
  );
}
