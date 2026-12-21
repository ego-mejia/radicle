import { useMemo } from 'react';
import { useTheme } from 'styled-components';
import { SproutFigure } from '../../../../components/art/SproutFigure';
import { isSproutKind } from '../../../../components/art/sprout';
import type { Expression } from '../../../assistant/lib/engine';
import { stillPose } from '../../../assistant/lib/render';
import { agentColor } from '../../lib/color';

type Props = {
  color?: string | null;
  /** The agent's sprout from the API; without a known one, its role suggests it. */
  sprout?: string | null;
  role?: string | null;
  size?: number;
  expression?: Expression;
  label?: string;
};

/** An agent in the sprout art (lab P): its color, the sprout of its role, one still frame. */
export function AgentFigure({ color, sprout, role, size = 44, expression = 'idle', label }: Props) {
  const theme = useTheme();
  const body = agentColor(color, theme.color.radi);
  const pose = useMemo(() => stillPose(expression), [expression]);
  return (
    <SproutFigure
      color={body}
      sprout={isSproutKind(sprout) ? sprout : null}
      role={role}
      size={size}
      pose={pose}
      label={label}
    />
  );
}
