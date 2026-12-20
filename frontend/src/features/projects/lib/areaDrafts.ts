import { AREA_COLORS } from '../../../styles/theme';

/** An area being written in the New project form, before the project exists. */
export type AreaDraft = { id: string; name: string; color: string; icon: string | null };

const COLORS = Object.values(AREA_COLORS);
let next = 0;

export function newDraft(name = '', index = 0, icon: string | null = null): AreaDraft {
  next += 1;
  return {
    id: `area-${next}`,
    name,
    color: COLORS[index % COLORS.length] ?? AREA_COLORS.lime,
    icon,
  };
}

/** An empty row in the first color no other area uses yet. */
export function nextDraft(drafts: AreaDraft[]): AreaDraft {
  const used = new Set(drafts.map((d) => d.color));
  const free = COLORS.findIndex((color) => !used.has(color));
  return newDraft('', free < 0 ? drafts.length : free);
}

/** Three areas most projects start with; people rename or remove them. */
export function suggestedDrafts(t: (key: string) => string): AreaDraft[] {
  return [
    newDraft(t('projects.areas.suggested.product'), 4, 'layout-dashboard'),
    newDraft(t('projects.areas.suggested.engineering'), 3, 'code'),
    newDraft(t('projects.areas.suggested.design'), 6, 'palette'),
  ];
}

/** What the API takes: named areas only, names trimmed. */
export function toAreaCreate(drafts: AreaDraft[]) {
  return drafts
    .filter((d) => d.name.trim())
    .map((d) => ({ name: d.name.trim(), color: d.color, icon: d.icon }));
}
