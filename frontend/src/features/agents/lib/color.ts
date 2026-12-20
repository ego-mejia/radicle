/** Mixes a hex color with black (amount < 0) or white (amount > 0), for an agent's shading. */
export function tint(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const target = amount < 0 ? 0 : 255;
  const k = Math.abs(amount);
  const ch = (shift: number) => {
    const c = (n >> shift) & 255;
    return Math.round(c + (target - c) * k)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${ch(16)}${ch(8)}${ch(0)}`.toUpperCase();
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/** The agent's own color, or the fallback when it has none or it is not a hex color. */
export function agentColor(color: string | null | undefined, fallback: string): string {
  return color && HEX.test(color) ? color : fallback;
}
