import { COVER_COLORS as C } from '../../../../styles/theme';

// The catalog of covers by key, as the backend lists it (folio/services/covers.py).

export const COLORS: Record<string, string> = {
  ink: C.ink,
  lime: C.lime,
  moss: C.moss,
  teal: C.teal,
  blue: C.blue,
  violet: C.violet,
  magenta: C.magenta,
  orange: C.orange,
};

const blend = (from: string, to: string) => `linear-gradient(135deg, ${from}, ${to})`;

export const GRADIENTS: Record<string, string> = {
  lime: blend(C.lime, C.sprout),
  sea: blend(C.blue, C.sky),
  grape: blend(C.violet, C.lilac),
  dusk: blend(C.orange, C.magenta),
  forest: blend(C.moss, C.teal),
  night: blend(C.night, C.blue),
  dawn: blend(C.limeSoft, C.sky),
  ember: blend(C.red, C.amber),
};

export const GALLERY = ['hills', 'sea', 'sunset', 'stripes', 'night', 'leaves'] as const;

/** `color-lime` → its background; gallery images and unknown keys have none. */
export function presetBackground(preset: string): string | null {
  const dash = preset.indexOf('-');
  const [kind, name] = [preset.slice(0, dash), preset.slice(dash + 1)];
  if (kind === 'color') return COLORS[name] ?? null;
  if (kind === 'gradient') return GRADIENTS[name] ?? null;
  return null;
}

/** `gallery-hills` → `hills`. */
export function galleryName(preset: string | null): string | null {
  return preset?.startsWith('gallery-') ? preset.slice('gallery-'.length) : null;
}
