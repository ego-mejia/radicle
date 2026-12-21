/**
 * The sprout art (lab P, picked 2026-12-21): a round body in the character's color, a sprout
 * on top that says its role and ink eyes. Agents and Radi share it; Radi's sprout is the two
 * leaves of the app icon. Everything is drawn in a 100-unit box and returned as SVG markup.
 */

export const SPROUT_KINDS = ['leaves', 'bolt', 'pixels', 'magnifier', 'feather', 'fan'] as const;
export type SproutKind = (typeof SPROUT_KINDS)[number];

/** Character art colors, like the logo: not UI theme tokens. */
export const INK = '#17181B';
export const RADI_COLOR = '#C6F432';
type Trio = [string, string, string];
const GREEN_LEAVES: Trio = ['#E0FA74', '#8FC51C', '#7AAE12'];
const VEIN = 'rgba(23,24,27,.25)';
/** The figure without a background shape, framed tight. */
export const VIEWBOX = '9 4 82 82';

const f = (n: number) => Math.round(n * 100) / 100;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const HEX = /^#[0-9a-fA-F]{6}$/;
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Mixes two hex colors; `t` = 0 is `a`, 1 is `b`. */
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a);
  const y = rgb(b);
  return `#${x
    .map((v, i) =>
      clamp(Math.round(v + (y[i]! - v) * t), 0, 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`.toUpperCase();
}
export const lite = (c: string, t: number) => mix(c, '#FFFFFF', t);
export const dark = (c: string, t: number) => mix(c, '#000000', t);

const RULES: [RegExp, SproutKind][] = [
  [/front|\bui\b|\bux\b|pixel|dise[ñn]o|design/, 'pixels'],
  [/back|\bapi\b|server|servidor|bolt|datos|data/, 'bolt'],
  [/review|revis|\bqa\b|test|prueba|calidad|lupa/, 'magnifier'],
  [/\bdocs?\b|document|writ|escrib|redac|content|feather/, 'feather'],
  [/infra|\bops\b|devops|deploy|despliegue|platform|plataforma|\bsre\b|atlas/, 'fan'],
];

/** The sprout a role suggests: Backend gets the bolt, Docs the feather; anything else, leaves. */
export function suggestSprout(role?: string | null): SproutKind {
  const text = (role ?? '').toLowerCase();
  return RULES.find(([re]) => re.test(text))?.[1] ?? 'leaves';
}

export function isSproutKind(value: unknown): value is SproutKind {
  return typeof value === 'string' && (SPROUT_KINDS as readonly string[]).includes(value);
}

/** A leaf from its base to its tip, `w` wide, with an optional vein. */
export function leaf(
  bx: number,
  by: number,
  tx: number,
  ty: number,
  w: number,
  fill: string,
  vein?: string,
): string {
  const dx = tx - bx;
  const dy = ty - by;
  const len = Math.hypot(dx, dy);
  const nx = -dy / len;
  const ny = dx / len;
  const p = (a: number, o: number) => `${f(bx + dx * a + nx * o)} ${f(by + dy * a + ny * o)}`;
  let s = `<path d="M${f(bx)} ${f(by)} C${p(0.22, w)} ${p(0.68, w * 0.95)} ${f(tx)} ${f(ty)} C${p(0.68, -w * 0.95)} ${p(0.22, -w)} ${f(bx)} ${f(by)}Z" fill="${fill}"/>`;
  if (vein)
    s += `<path d="M${p(0.1, 0)} Q${p(0.5, w * 0.12)} ${p(0.84, 0)}" fill="none" stroke="${vein}" stroke-width="${f(Math.max(0.7, w * 0.15))}" stroke-linecap="round"/>`;
  return s;
}

type Pt = [number, number];
/** A stem: a cubic curve drawn as a shape that tapers from `w0` to `w1`, round at the top. */
export function taper(P: [Pt, Pt, Pt, Pt], w0: number, w1: number, fill: string): string {
  const B = (t: number, i: 0 | 1) =>
    (1 - t) ** 3 * P[0][i] +
    3 * (1 - t) ** 2 * t * P[1][i] +
    3 * (1 - t) * t * t * P[2][i] +
    t ** 3 * P[3][i];
  const D = (t: number, i: 0 | 1) =>
    3 * (1 - t) ** 2 * (P[1][i] - P[0][i]) +
    6 * (1 - t) * t * (P[2][i] - P[1][i]) +
    3 * t * t * (P[3][i] - P[2][i]);
  const L: Pt[] = [];
  const R: Pt[] = [];
  for (let k = 0; k <= 24; k++) {
    const t = k / 24;
    const [x, y, dx, dy] = [B(t, 0), B(t, 1), D(t, 0), D(t, 1)];
    const l = Math.hypot(dx, dy) || 1;
    const w = (w0 + (w1 - w0) * t) / 2;
    L.push([x - (dy / l) * w, y + (dx / l) * w]);
    R.push([x + (dy / l) * w, y - (dx / l) * w]);
  }
  const d = [...L, ...R.reverse()].map(([x, y]) => `${f(x)} ${f(y)}`).join('L');
  return `<path d="M${d}Z" fill="${fill}"/><circle cx="${f(B(1, 0))}" cy="${f(B(1, 1))}" r="${f(w1 / 2)}" fill="${fill}"/>`;
}

type Paint = { a: string; b: string; stem: string; vein: string };
const squares = (cells: Pt[], fill: string) =>
  cells.map(([x, y]) => `<rect x="${x}" y="${y}" width="5.4" height="5.4" rx="1.1" fill="${fill}"/>`).join(''); // prettier-ignore

function quill(L: Paint): string {
  let s = leaf(50, 36, 66, 6, 7.8, L.a, L.vein);
  for (const t of [0.35, 0.5, 0.65, 0.8]) {
    const [x, y] = [50 + 16 * t, 36 - 30 * t];
    s += `<path d="M${f(x)} ${f(y)} l${f(-4.2 * (1 - t) - 1.6)} ${f(-1.2)}" stroke="${L.vein}" stroke-width=".8" stroke-linecap="round"/>`;
    s += `<path d="M${f(x)} ${f(y)} l${f(3.6 * (1 - t) + 1.4)} ${f(2.2)}" stroke="${L.vein}" stroke-width=".8" stroke-linecap="round"/>`;
  }
  return taper([[50, 38], [50, 36], [50, 35], [50, 33]], 3, 2.6, L.stem) + s; // prettier-ignore
}

/** Each sprout says a role. `leaves` is Radi's and the app icon's. */
export const SPROUTS: Record<SproutKind, (L: Paint) => string> = {
  leaves: (L) =>
    taper([[50, 37], [50, 31], [51, 27], [52, 22]], 3.2, 2.3, L.stem) + // prettier-ignore
    leaf(52, 25, 70, 15, 6.5, L.a, L.vein) +
    leaf(50, 27, 33, 18, 5.2, L.b, L.vein),
  bolt: (L) =>
    `<path d="M55.5 9 L43.5 24.5 H50.5 L46 37 L59 20 H51.8 L57.5 9Z" fill="${L.a}" stroke="${L.stem}" stroke-width="1.2" stroke-linejoin="round"/>` +
    leaf(50, 30, 36, 24, 4.4, L.b, L.vein),
  pixels: (L) =>
    taper([[50, 37], [50, 33], [50, 29], [50, 25]], 3.2, 2.6, L.stem) + // prettier-ignore
    squares([[51, 22], [56, 22], [56, 17], [61, 17], [61, 12]], L.a) + // prettier-ignore
    squares([[43.6, 25], [38.6, 25], [38.6, 20], [33.6, 20]], L.b), // prettier-ignore
  magnifier: (L) =>
    taper([[50, 37], [50, 32], [50.5, 27], [51.5, 23]], 3.2, 2.6, L.stem) + // prettier-ignore
    `<circle cx="57" cy="15.5" r="7.6" fill="#fff" fill-opacity=".45" stroke="${L.a}" stroke-width="3.6"/>` +
    leaf(50, 31, 38, 25, 4.6, L.b, L.vein),
  feather: quill,
  fan: (L) =>
    taper([[50, 37], [50, 33], [50, 30], [50, 27]], 3.2, 2.6, L.stem) + // prettier-ignore
    leaf(50, 28, 34, 17, 5.4, L.b, L.vein) +
    leaf(50, 28, 66, 17, 5.4, L.b, L.vein) +
    leaf(50, 28, 50, 9, 5.6, L.a, L.vein),
};

export const BODY = 'M50 34 C67 34 77 48 77 61 C77 74 65 84 50 84 C35 84 23 74 23 61 C23 48 33 34 50 34Z'; // prettier-ignore

/** How the figure stands in one frame. Every field has a resting value in `REST`. */
export type Pose = {
  /** Where the eyes look, about -1 to 1. */
  eyeX: number;
  eyeY: number;
  /** Eye height and width, 1 at rest. */
  open: number;
  wide: number;
  /** 0 open, 1 closed (blinks and naps). */
  lid: number;
  /** 0 to 1: smiling eyes, a wink of the left eye, thinking (smaller eyes). */
  happy: number;
  wink: number;
  focus: number;
  /** Body: squash from the ground, sideways stretch, lean in degrees, jump and drift. */
  squash: number;
  stretchX: number;
  tilt: number;
  lift: number;
  bodyX: number;
  bodyY: number;
  /** Size, 1 at rest; the sprout's sway in degrees. */
  scale: number;
  sway: number;
  sleepy: number;
  time: number;
};
export const REST: Pose = {
  eyeX: 0,
  eyeY: 0,
  open: 1,
  wide: 1,
  lid: 0,
  happy: 0,
  wink: 0,
  focus: 0,
  squash: 0,
  stretchX: 0,
  tilt: 0,
  lift: 0,
  bodyX: 0,
  bodyY: 0,
  scale: 1,
  sway: 0,
  sleepy: 0,
  time: 0,
};

/** Who is drawn: its color and sprout. Radi keeps green leaves; agents' match their body. */
export type Look = { color: string; sprout: SproutKind; greenLeaves?: boolean; id: string };

const EYES: Pt[] = [
  [41.5, 61],
  [58.5, 61],
];
const arc = (x: number, y: number, up: boolean, w: number) =>
  `<path d="M${f(x - 4.8 * w)} ${f(y + (up ? 2 : 0))} Q${f(x)} ${f(y + (up ? -7 : 4))} ${f(x + 4.8 * w)} ${f(y + (up ? 2 : 0))}" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;

/** The eyes: ovals that look around and blink; arcs when smiling, winking or asleep. */
export function eyes(p: Pose): string {
  const gx = clamp(p.eyeX, -1.2, 1.2) * 3.4;
  const gy = clamp(p.eyeY, -1.2, 1.2) * 2.8;
  const shrink = 1 - clamp(p.focus, 0, 1) * 0.14;
  const rx = 4.6 * p.wide * shrink;
  const ry0 = 7.4 * p.open * shrink;
  return EYES.map(([ex, ey], i) => {
    const x = 50 + (ex - 50) * p.wide + gx;
    const y = ey + gy;
    if (i === 0 && p.wink > 0.5) return arc(x, y + 1, false, p.wide);
    if (p.lid > 0.88) return arc(x, y + 2, false, p.wide);
    if (p.happy > 0.5) return arc(x, y, true, p.wide);
    const ry = Math.max(ry0 * (1 - p.lid) * (1 - clamp(p.happy, 0, 1)), 0.9);
    // The lid closes from the top, so a half-closed eye sits lower.
    return `<ellipse cx="${f(x)}" cy="${f(y + (ry0 - ry) * 0.55)}" rx="${f(rx)}" ry="${f(ry)}" fill="${INK}"/>`;
  }).join('');
}

const lg = (id: string, a: string, b: string, x2: number, y2: number) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;

/** The figure as SVG markup. `look.color` must be a #RRGGBB color; ids are made unique by `look.id`. */
export function sproutSvg(look: Look, pose: Partial<Pose> = {}, viewBox = VIEWBOX): string {
  const p: Pose = { ...REST, ...pose };
  const c = HEX.test(look.color) ? look.color : RADI_COLOR;
  const id = look.id.replace(/[^a-zA-Z0-9_-]/g, '');
  const [gB, gL, gL2] = [`${id}-b`, `${id}-l`, `${id}-m`];
  const leaves: Trio = look.greenLeaves
    ? GREEN_LEAVES
    : [lite(c, 0.3), dark(c, 0.1), dark(c, 0.22)];
  const paint: Paint = { a: `url(#${gL})`, b: `url(#${gL2})`, stem: leaves[2], vein: VEIN };
  const sx = (1 + p.squash * 0.7 + Math.abs(p.stretchX)) * p.scale;
  const sy = (1 - p.squash) * p.scale;
  const body =
    `<g transform="translate(${f(p.bodyX)} ${f(p.lift + p.bodyY)}) rotate(${f(p.tilt)} 50 84) translate(50 84) scale(${f(sx)} ${f(sy)}) translate(-50 -84)">` +
    `<g transform="rotate(${f(p.sway)} 50 37)">${SPROUTS[look.sprout](paint)}</g>` +
    `<path d="${BODY}" fill="url(#${gB})"/>` +
    `<ellipse cx="${f(36 + p.eyeX * 0.9)}" cy="${f(47 + p.eyeY * 0.7)}" rx="6" ry="3.4" transform="rotate(-35 36 47)" fill="#fff" opacity=".42"/>` +
    eyes(p) +
    '</g>';
  let zs = '';
  if (p.sleepy > 0.5) {
    for (let i = 0; i < 2; i++) {
      const t = (p.time / 2.4 + i * 0.5) % 1;
      zs += `<text x="${f(72 + t * 9)}" y="${f(36 - t * 16)}" font-family="system-ui, sans-serif" font-weight="700" font-size="${f(7 + t * 5)}" fill="${dark(c, 0.35)}" opacity="${f(Math.sin(t * Math.PI))}">z</text>`;
    }
  }
  const defs = `<defs>${lg(gB, lite(c, 0.28), dark(c, 0.16), 0.35, 1)}${lg(gL, leaves[0], leaves[1], 1, 1)}${lg(gL2, leaves[0], leaves[1], 0, 1)}</defs>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" aria-hidden="true">${defs}${body}${zs}</svg>`;
}
