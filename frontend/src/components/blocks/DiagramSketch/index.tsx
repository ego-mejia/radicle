import { useId } from 'react';
import { useTheme } from 'styled-components';
import { layout } from './layout';
import { parseSketch } from './parse';

/** A small picture of a Mermaid diagram (RAD-204): its boxes and lines, for a card. Null when
 * it is a kind it doesn't know. */
export function DiagramSketch({ source, label }: { source: string; label?: string }) {
  const { color, fonts } = useTheme();
  const tip = `tip${useId().replace(/\W/g, '')}`;
  const sketch = parseSketch(source);
  if (!sketch) return null;
  const { width, height, w, h, boxes, lines } = layout(sketch);
  return (
    <svg viewBox={`-8 -8 ${width + 16} ${height + 16}`} role="img" aria-label={label ?? 'Mermaid'}>
      <marker id={tip} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" orient="auto">
        <path d="M0 0L8 4L0 8z" fill={color.textMuted} />
      </marker>
      <g fill="none" stroke={color.textMuted} strokeWidth={1.6}>
        {lines.map((d) => (
          <path key={d} d={d} markerEnd={`url(#${tip})`} />
        ))}
      </g>
      {boxes.map((b, i) => (
        <g key={b.id}>
          <rect
            x={b.x}
            y={b.y}
            width={w}
            height={h}
            rx={8}
            fill={i ? color.surface2 : color.accentSoft}
            stroke={i ? color.border : color.accent}
            strokeWidth={1.4}
          />
          <text
            x={b.x + w / 2}
            y={b.y + h / 2 + 4.5}
            textAnchor="middle"
            fontSize={13}
            fontFamily={fonts.ui}
            fill={color.text}
          >
            {b.text}
          </text>
        </g>
      ))}
    </svg>
  );
}
