import { SproutFigure } from '../../art/SproutFigure';
import { RADI_COLOR } from '../../art/sprout';
import { Circle } from './style';

type Props = {
  handle: string;
  name?: string;
  kind?: 'human' | 'agent' | 'system';
  size?: number;
};

function hue(text: string): number {
  let hash = 0;
  for (const ch of text) hash = (hash * 31 + ch.charCodeAt(0)) % 360;
  return hash;
}

/** A stable #RRGGBB for a handle: the agent's body when the avatar has no color to go by. */
function hueHex(h: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = 0.55 * Math.min(0.58, 1 - 0.58);
  const ch = (n: number) =>
    Math.round(255 * (0.58 - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))))
      .toString(16)
      .padStart(2, '0');
  return `#${ch(0)}${ch(8)}${ch(4)}`;
}

/** Initials for people; agents and Gumball Factory itself (system, as Radi) in the sprout art. */
export function Avatar({ handle, name, kind = 'human', size = 22 }: Props) {
  const label = name ? `${name} (@${handle})` : `@${handle}`;
  if (kind !== 'human') {
    const system = kind === 'system';
    return (
      <SproutFigure
        color={system ? RADI_COLOR : hueHex(hue(handle))}
        sprout={system ? 'leaves' : null}
        role={name ?? handle}
        greenLeaves={system}
        size={size}
        label={label}
        title={label}
      />
    );
  }
  const initials = (name || handle)
    .split(/[\s_-]+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2);
  return (
    <Circle $size={size} $hue={hue(handle)} title={label} aria-label={label} role="img">
      {initials}
    </Circle>
  );
}
