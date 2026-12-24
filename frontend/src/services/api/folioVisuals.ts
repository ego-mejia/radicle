import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];
export type FoundVisual = S['FoundVisualOut'];
export type VisualResults = S['VisualsOut'];
export type SavedVisual = S['SavedVisualOut'];
export type VisualKind = FoundVisual['kind'];

export const VISUAL_KINDS = [
  'diagram',
  'image',
  'chart',
  'interactive',
] as const satisfies readonly VisualKind[];

export type VisualFilters = { space?: string; project?: string; kind?: VisualKind };

export const visualKeys = {
  all: ['folio', 'visuals'] as const,
  list: (q: string, filters: VisualFilters) => ['folio', 'visuals', 'list', q, filters] as const,
  one: (id: string) => ['folio', 'visuals', 'one', id] as const,
};

/** The visuals of the pages you can see most like `q`, or the newest ones (RAD-204). */
export async function fetchVisuals(q: string, filters: VisualFilters): Promise<VisualResults> {
  const query = { ...filters, q: q.trim() || undefined, limit: 48 };
  return unwrap(await api.GET('/api/v1/folio/visuals', { params: { query } }));
}

export async function fetchVisual(id: string): Promise<FoundVisual> {
  return unwrap(await api.GET('/api/v1/folio/visuals/{ref}', { params: { path: { ref: id } } }));
}

export type NewVisual = {
  title: string;
  description: string;
  /** What it is: a file, or its source. */
  content: File | string;
  kind: VisualKind | null;
  tags: string;
  project: string;
  language: 'es' | 'en';
};

/** Keep a visual on its own page of a space; its author and date are filled in. */
export async function saveVisual(space: string, visual: NewVisual): Promise<SavedVisual> {
  const { content, ...fields } = visual;
  const body = new FormData();
  body.append(typeof content === 'string' ? 'code' : 'file', content);
  for (const [name, value] of Object.entries(fields)) if (value) body.append(name, value);
  return unwrap(
    await api.POST('/api/v1/folio/spaces/{key}/visuals', {
      params: { path: { key: space } },
      // openapi-fetch sends FormData as is.
      body: body as never,
    }),
  );
}
