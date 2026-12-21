import { useId, useMemo } from 'react';
import { type Pose, type SproutKind, sproutSvg, suggestSprout } from '../sprout';
import * as S from './style';

type Props = {
  /** The body color, #RRGGBB. */
  color: string;
  /** The stored sprout; without one, the role suggests it. */
  sprout?: SproutKind | null;
  role?: string | null;
  greenLeaves?: boolean;
  size?: number;
  pose?: Partial<Pose>;
  label?: string;
  title?: string;
};

/** A character in the sprout art, still: an agent, or Radi with green leaves. */
export function SproutFigure(props: Props) {
  const { color, sprout, role, greenLeaves, size = 44, pose, label, title } = props;
  const id = useId();
  const kind = sprout ?? suggestSprout(role);
  const svg = useMemo(
    () => sproutSvg({ color, sprout: kind, greenLeaves, id: `sprout-${id}` }, pose),
    [color, kind, greenLeaves, id, pose],
  );
  return (
    <S.Figure
      $size={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      title={title}
      aria-hidden={label ? undefined : true}
      data-sprout={kind}
      // The markup is built from numbers, a validated hex color and a known sprout, never input.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
