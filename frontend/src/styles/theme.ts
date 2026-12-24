// Radicle's identity (ADR 0047, docs/radicle/ui.md; main color per ADR 0053): lime
// #C6F432 with black text on it, cool backgrounds, an ink sidebar, medium corners, Bricolage
// Grotesque 800 titles and Figtree text. Lime is the main color in both themes; text never
// goes lime on a light surface (accentText is ink there). Components read the tokens through
// styled-components: `${({ theme }) => theme.color.accent}`.

const fonts = {
  ui: "'Figtree', system-ui, -apple-system, 'Segoe UI', sans-serif",
  title: "'Bricolage Grotesque', 'Figtree', system-ui, -apple-system, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
};

const space = { xs: '4px', sm: '8px', md: '12px', lg: '16px', xl: '24px', xxl: '32px' };
const radius = { sm: '6px', md: '8px', lg: '12px', full: '999px' };
const fontSize = { xs: '11px', sm: '12px', md: '13px', lg: '15px', xl: '18px', xxl: '24px' };

export type ThemeMode = 'light' | 'dark';

type Palette = Record<
  | 'bg'
  | 'surface'
  | 'surface2'
  | 'border'
  | 'text'
  | 'textMuted'
  | 'accent'
  | 'accentText'
  | 'accentFill'
  | 'onAccent'
  | 'accentSoft'
  | 'danger'
  | 'warning'
  | 'info'
  | 'violet'
  | 'green'
  | 'catTodo'
  | 'catProgress'
  | 'catDone'
  | 'radi'
  | 'radiEye'
  | 'hero'
  | 'heroText'
  | 'heroMuted',
  string
>;

/** The color of each project (RAD-207), saved by name. Every theme has its own tones: they
 * are text (the project's key), so each one reads at 4.5:1 on the surfaces of its theme. New
 * projects take them in this order, which keeps each one far from the next. */
const projectLight = {
  lime: '#456F0D',
  blue: '#0F5FF6',
  orange: '#B34700',
  violet: '#6B10C5',
  teal: '#0B767C',
  magenta: '#B903C2',
  amber: '#7A5C00',
  red: '#C4124F',
  gray: '#565A61',
};

export type ProjectColorName = keyof typeof projectLight;
export const PROJECT_COLOR_NAMES = Object.keys(projectLight) as ProjectColorName[];

const projectDark: Record<ProjectColorName, string> = {
  lime: '#C6F432',
  blue: '#4C96FF',
  orange: '#FF9A4D',
  violet: '#B79BFF',
  teal: '#2DD4BF',
  magenta: '#F871F0',
  amber: '#E5B800',
  red: '#FF6474',
  gray: '#A3A6AD',
};

export type Theme = {
  mode: ThemeMode;
  color: Palette;
  project: Record<ProjectColorName, string>;
  fonts: typeof fonts;
  space: typeof space;
  radius: typeof radius;
  fontSize: typeof fontSize;
};

export const lightTheme: Theme = {
  mode: 'light',
  project: projectLight,
  color: {
    bg: '#F6F8FB',
    surface: '#FFFFFF',
    surface2: '#EEF1F6',
    border: '#E5E9F0',
    text: '#16171A',
    textMuted: '#62666D',
    // The main color (ADR 0053): fills, selected states, focus rings, progress and marks.
    accent: '#C6F432',
    // Text that carries the accent: ink on light surfaces, next to a lime mark or chip.
    accentText: '#16171A',
    accentFill: '#C6F432',
    onAccent: '#000000',
    accentSoft: '#EEF9CF',
    danger: '#DC2626',
    warning: '#B45309',
    // Folio's blue and purple status labels.
    info: '#1D4ED8',
    violet: '#6D28D9',
    // Green as content, never the main color: a doc's green text or choice, added lines,
    // passed checks, space tiles. Reads at 4.5:1 on the background.
    green: '#4D7C0F',
    // Status categories in charts: grey to do, lime in progress, dark green done.
    catTodo: '#9CA3AF',
    catProgress: '#C6F432',
    catDone: '#4D7C0F',
    // Radi, the mascot: the logo is his green with his eyes.
    radi: '#7BC62D',
    radiEye: '#FFFFFF',
    // The dark band at the top of a Folio space and its sections (RAD-57), in both themes.
    hero: '#0F1012',
    heroText: '#F9FAFB',
    heroMuted: '#C9CDD3',
  },
  fonts,
  space,
  radius,
  fontSize,
};

export const darkTheme: Theme = {
  ...lightTheme,
  mode: 'dark',
  project: projectDark,
  color: {
    bg: '#111419',
    surface: '#14171C',
    surface2: '#1C2027',
    border: '#272C34',
    text: '#E8E8EA',
    textMuted: '#A0A3A9',
    accent: '#C6F432',
    accentText: '#C6F432',
    accentFill: '#C6F432',
    onAccent: '#000000',
    accentSoft: '#252E10',
    danger: '#F87171',
    warning: '#F5A524',
    info: '#60A5FA',
    violet: '#A78BFA',
    green: '#A3E635',
    catTodo: '#4B5563',
    catProgress: '#C6F432',
    catDone: '#65A30D',
    radi: '#7BC62D',
    radiEye: '#FFFFFF',
    hero: '#08090A',
    heroText: '#F9FAFB',
    heroMuted: '#C9CDD3',
  },
};

export const themes: Record<ThemeMode, Theme> = { light: lightTheme, dark: darkTheme };

/** Colors people pick for an area. They are saved with the area, so they stay fixed in both
 * themes; each reads on white and on the dark surface. */
export const AREA_COLORS = {
  lime: '#4D7C0F',
  green: '#7BC62D',
  teal: '#0E7490',
  blue: '#1D4ED8',
  violet: '#7764FD',
  magenta: '#C026D3',
  red: '#E11D48',
  orange: '#EA580C',
  amber: '#B45309',
  gray: '#62666D',
} as const;

export type AreaColorName = keyof typeof AREA_COLORS;

/** Colors of the Docs covers (RAD-186): the palette's, saved with a cover by key, so a
 * cover looks the same in both themes. Text over a cover is heroText with a shadow. */
export const COVER_COLORS = {
  night: '#0F1012',
  ink: '#16171A',
  lime: '#C6F432',
  limeSoft: '#EEF9CF',
  sprout: '#7BC62D',
  moss: '#4D7C0F',
  teal: '#0E7490',
  blue: '#1D4ED8',
  sky: '#60A5FA',
  violet: '#7764FD',
  lilac: '#A78BFA',
  magenta: '#C026D3',
  red: '#E11D48',
  orange: '#EA580C',
  amber: '#B45309',
  sun: '#F5A524',
  mist: '#EEF1F6',
} as const;

/** The sidebar is ink in both themes: what is inside it reads this theme instead. */
export const inkTheme: Theme = {
  ...darkTheme,
  color: {
    ...darkTheme.color,
    bg: '#17181B',
    surface: '#17181B',
    surface2: '#26272B',
    border: '#2B2C31',
    text: '#ECECEE',
    textMuted: '#A3A6AD',
    accentSoft: '#2B2C31',
  },
};
