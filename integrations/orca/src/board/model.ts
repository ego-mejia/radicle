/** The board: the views someone keeps, in one list for the panel and the wide tab. */

export type Source =
  | { kind: 'projects' }
  | { kind: 'branches' }
  | { kind: 'waves' | 'load'; project: string; milestone: string }
  | { kind: 'ticket' | 'map'; ticket: string };

export type View = {
  id: string;
  source: Source;
  /** The name someone gave it; null while it goes by what it shows. */
  name: string | null;
  pinned: boolean;
  /** Where it is on the wall; null until it is placed. */
  at: { x: number; y: number } | null;
  /** When someone kept it. */
  savedAt: string | null;
};

export const sameSource = (a: Source, b: Source): boolean => sourceId(a) === sourceId(b);

/** What a view shows, as text: two views of the same thing are one view. */
export function sourceId(source: Source): string {
  if (source.kind === 'projects' || source.kind === 'branches') return source.kind;
  return 'ticket' in source
    ? JSON.stringify([source.kind, source.ticket])
    : JSON.stringify([source.kind, source.project, source.milestone]);
}

/** null when it is not something this version draws. */
export function readSource(value: unknown): Source | null {
  const { kind, project, milestone, ticket } = (value ?? {}) as Record<string, unknown>;
  if (kind === 'projects' || kind === 'branches') return { kind };
  if ((kind === 'waves' || kind === 'load') && typeof project === 'string') {
    return typeof milestone === 'string' ? { kind, project, milestone } : null;
  }
  if ((kind === 'ticket' || kind === 'map') && typeof ticket === 'string') return { kind, ticket };
  return null;
}

/** The board as it was kept, leaving out what this version does not know how to draw. */
export function readBoard(stored: unknown): View[] {
  if (!Array.isArray(stored)) return [];
  return stored.flatMap((item: Partial<View> | null) => {
    const source = readSource(item?.source);
    if (!source || !item) return [];
    const { at } = item;
    return [
      {
        id: sourceId(source),
        source,
        name: typeof item.name === 'string' && item.name ? item.name : null,
        pinned: item.pinned === true,
        at: at && Number.isFinite(at.x) && Number.isFinite(at.y) ? { x: at.x, y: at.y } : null,
        savedAt: Number.isFinite(Date.parse(item.savedAt ?? '')) ? (item.savedAt ?? null) : null,
      },
    ];
  });
}

export const addView = (
  views: View[],
  source: Source,
  savedAt: string = new Date().toISOString(),
): View[] =>
  views.some((view) => sameSource(view.source, source))
    ? views
    : [{ id: sourceId(source), source, name: null, pinned: false, at: null, savedAt }, ...views];

export const removeView = (views: View[], id: string): View[] =>
  views.filter((view) => view.id !== id);

export const changeView = (views: View[], id: string, changes: Partial<View>): View[] =>
  views.map((view) => (view.id === id ? { ...view, ...changes } : view));

/** Pinned views go first; each group keeps its own order. */
export const ordered = (views: View[]): View[] => [
  ...views.filter((view) => view.pinned),
  ...views.filter((view) => !view.pinned),
];

/** Moves a view one place up or down among those of its group. */
export function moveView(views: View[], id: string, step: 1 | -1): View[] {
  const list = ordered(views);
  const from = list.findIndex((view) => view.id === id);
  const [view, other] = [list[from], list[from + step]];
  if (!view || !other || view.pinned !== other.pinned) return views;
  list[from] = other;
  list[from + step] = view;
  return list;
}

export const CARD = { width: 316, gap: 22, edge: 24 };

/** Places the views that have no place, or all of them, in columns as even as they go. */
export function layout(
  views: View[],
  width: number,
  heightOf: (view: View) => number,
  all = false,
): View[] {
  const step = CARD.width + CARD.gap;
  const count = Math.max(1, Math.floor((width - CARD.edge + CARD.gap) / step));
  const bottoms = Array.from({ length: count }, () => CARD.edge);
  const columnOf = (x: number) =>
    Math.min(count - 1, Math.max(0, Math.round((x - CARD.edge) / step)));
  if (!all) {
    for (const view of views) {
      if (!view.at) continue;
      const column = columnOf(view.at.x);
      const bottom = view.at.y + heightOf(view) + CARD.gap;
      bottoms[column] = Math.max(bottoms[column] ?? 0, bottom);
    }
  }
  const placed = new Map<string, View['at']>();
  for (const view of ordered(views)) {
    if (view.at && !all) continue;
    const y = Math.min(...bottoms);
    const column = bottoms.indexOf(y);
    placed.set(view.id, { x: CARD.edge + column * step, y });
    bottoms[column] = y + heightOf(view) + CARD.gap;
  }
  return views.map((view) => ({ ...view, at: placed.get(view.id) ?? view.at }));
}
