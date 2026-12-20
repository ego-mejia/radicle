import { useId, useMemo } from 'react';
import { useTheme } from 'styled-components';
import { Engine, RIG, type Expression } from '../../../assistant/lib/engine';
import { renderRadi } from '../../../assistant/lib/render';
import { agentColor, tint } from '../../lib/color';
import * as S from './style';

type Props = { color?: string | null; size?: number; expression?: Expression; label?: string };

/** An agent drawn with Radi's own rig in its color (ADR 0047 D17): one still frame. */
export function AgentFigure({ color, size = 44, expression = 'idle', label }: Props) {
  const theme = useTheme();
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const body = agentColor(color, theme.color.radi);
  const svg = useMemo(() => {
    const rig = { ...RIG, body, shade: tint(body, -0.38), light: tint(body, 0.45) };
    const engine = new Engine(rig);
    engine.setExpression(expression);
    // Let the expression settle in small steps: one big step makes the springs overshoot.
    let frame = engine.step(1 / 60);
    for (let i = 0; i < 59; i++) frame = engine.step(1 / 60);
    return renderRadi(rig, frame, `agent-${id}`);
  }, [body, expression, id]);
  return (
    <S.Figure
      $size={size}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      // The markup is built here from numbers and a validated hex color, never from input.
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
