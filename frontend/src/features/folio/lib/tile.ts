import type { Theme } from '../../../styles/theme';

/** A space's tile color, stable per key, from the theme's status hues. */
export function spaceTileColor(theme: Theme, seed: string): string {
  const hues = [theme.color.accent, theme.color.info, theme.color.violet, theme.color.warning];
  let sum = 0;
  for (const ch of seed) sum += ch.charCodeAt(0);
  return hues[sum % hues.length] ?? theme.color.accent;
}
