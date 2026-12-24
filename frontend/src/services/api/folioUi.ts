import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];
export type UiElement = S['UiElementOut'];
export type UiCatalog = S['UiCatalogOut'];
export type UiCategory = UiElement['category'];
export type NewUiElement = S['UiElementIn'];
export type UiElementDraft = S['UiElementDraftOut'];

/** The categories a person can pick; `other` is for elements without one. */
export const UI_CATEGORIES = [
  'actions',
  'containers',
  'forms',
  'data',
  'messages',
  'navigation',
  'tokens',
] as const satisfies readonly UiCategory[];

export const uiKeys = {
  all: ['folio', 'ui'] as const,
  catalog: (space: string, q: string) => ['folio', 'ui', 'catalog', space, q] as const,
  element: (id: string) => ['folio', 'ui', 'element', id] as const,
};

/** The published UI elements of a space, with their preview (RAD-193). */
export async function fetchUiCatalog(space: string, q = ''): Promise<UiCatalog> {
  return unwrap(
    await api.GET('/api/v1/folio/ui-elements', {
      params: { query: { space, q: q.trim() || undefined } },
    }),
  );
}

export async function fetchUiElement(id: string): Promise<UiElement> {
  return unwrap(
    await api.GET('/api/v1/folio/ui-elements/{ref}', { params: { path: { ref: id } } }),
  );
}

export async function createUiElement(space: string, body: NewUiElement): Promise<UiElementDraft> {
  return unwrap(
    await api.POST('/api/v1/folio/spaces/{key}/ui-elements', {
      params: { path: { key: space } },
      body,
    }),
  );
}

/** Publishes Radicle's own elements in the space, to change them from there. */
export async function addStarterElements(space: string, language: 'es' | 'en') {
  return unwrap(
    await api.POST('/api/v1/folio/spaces/{key}/ui-elements/starter', {
      params: { path: { key: space } },
      body: { language },
    }),
  );
}
