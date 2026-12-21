/**
 * Gumball Factory logo: the app icon, Radi sprouting on a lima tile (ADR 0050).
 */
import { useId } from 'react';
import { ICON_ART as A } from './art';
import { Svg } from './style';

type Props = { size?: number; title?: string };

export function Logo({ size = 32, title = 'Gumball Factory' }: Props) {
  const id = useId();
  const tile = `${id}-tile`;
  const seed = `${id}-seed`;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title}>
      <defs>
        <linearGradient id={tile} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={A.tile[0]} />
          <stop offset="1" stopColor={A.tile[1]} />
        </linearGradient>
        <linearGradient id={seed} x1="0" y1="0" x2=".4" y2="1">
          <stop offset="0" stopColor={A.ink} />
          <stop offset="1" stopColor={A.inkLight} />
        </linearGradient>
      </defs>
      <rect
        className="badge"
        x=".3"
        y=".3"
        width="99.4"
        height="99.4"
        rx="22.5"
        fill={`url(#${tile})`}
        stroke={A.tileEdge}
        strokeWidth=".6"
      />
      <g className="sprout" fill={A.ink}>
        <path d={A.stem} />
        {A.stemCaps.map(([cx, cy, r]) => (
          <circle key={cy} cx={cx} cy={cy} r={r} />
        ))}
        {A.leaves.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <path className="seed" d={A.body} fill={`url(#${seed})`} />
      <ellipse
        cx="36"
        cy="47"
        rx="6"
        ry="3.4"
        transform="rotate(-35 36 47)"
        fill="#fff"
        opacity=".12"
      />
      <ellipse className="eye" cx="41.5" cy="61" rx="4.6" ry="7.4" fill={A.eye} />
      <ellipse className="eye" cx="58.5" cy="61" rx="4.6" ry="7.4" fill={A.eye} />
    </Svg>
  );
}
