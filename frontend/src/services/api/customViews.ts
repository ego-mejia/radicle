// Views put together with the blocks of the UI kit (RAD-178): what each block asks for is
// saved, and Radicle works out the figures for whoever opens it.

import type { BlockSpec, ComposedView, ViewRange } from '../../components/blocks/spec';
import { api, unwrap } from './client';
import type { components } from './schema';

export type CustomViewSummary = components['schemas']['CustomViewSummary'];
export type CustomView = ComposedView & { view: CustomViewSummary };
export type ViewDraft = Pick<ComposedView, 'title' | 'description' | 'range' | 'query'> & {
  blocks: BlockSpec[];
};

export const customViewKeys = {
  list: ['custom-views', 'list'] as const,
  // Under the tickets prefix: a ticket that changes refreshes the figures.
  drawn: (id: string, lang: string) => ['tickets', 'custom-view', id, lang] as const,
};

const langOf = (lang: string) => (lang.startsWith('es') ? ('es' as const) : ('en' as const));
// The server checks each block against its schema; the types say what they hold.
const view = (data: unknown) => data as CustomView;

export async function fetchCustomViews(): Promise<CustomViewSummary[]> {
  return unwrap(await api.GET('/api/v1/views')).items;
}

export async function fetchCustomView(id: string, range: ViewRange | undefined, lang: string) {
  const params = { path: { view_id: id }, query: { range, lang: langOf(lang) } };
  return view(unwrap(await api.GET('/api/v1/views/{view_id}', { params })));
}

/** Work out a view without saving it. */
export async function composeView(draft: ViewDraft, lang: string): Promise<ComposedView> {
  const params = { query: { lang: langOf(lang) } };
  return unwrap(
    await api.POST('/api/v1/views/compose', { params, body: draft }),
  ) as unknown as ComposedView;
}

export async function saveCustomView(draft: ViewDraft) {
  return view(unwrap(await api.POST('/api/v1/views', { body: draft })));
}

export async function changeCustomView(id: string, changes: Partial<ViewDraft>) {
  const params = { path: { view_id: id } };
  return view(unwrap(await api.PATCH('/api/v1/views/{view_id}', { params, body: changes })));
}

export async function copyCustomView(id: string) {
  const params = { path: { view_id: id } };
  return view(unwrap(await api.POST('/api/v1/views/{view_id}/copy', { params })));
}

export async function deleteCustomView(id: string) {
  unwrap(await api.DELETE('/api/v1/views/{view_id}', { params: { path: { view_id: id } } }));
}

export async function shareCustomView(id: string, body: { people: string[]; projects: string[] }) {
  const params = { path: { view_id: id } };
  return unwrap(await api.PUT('/api/v1/views/{view_id}/shares', { params, body }));
}
