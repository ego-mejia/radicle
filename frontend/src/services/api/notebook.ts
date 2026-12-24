// The developer's notebook (RAD-166): your own Pending and Closed pages, and where you left
// off. The chat fills it over MCP; the app shows it and acts on each entry.

import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];
export type Note = S['NoteOut'];
export type NotebookPage = S['NotebookPageOut'];
export type NotebookSummary = S['NotebookSummaryOut'];
export type NoteCreate = S['NoteCreate'];
export type NotePatch = S['NotePatch'];
export type NoteStart = S['NoteStart'];
export type NotebookTab = 'pending' | 'closed';
export type NotebookOrder = 'due' | 'added';

export const notebookKeys = {
  all: ['notebook'] as const,
  page: (tab: NotebookTab, order: NotebookOrder) => ['notebook', 'page', tab, order] as const,
  summary: (lang: string) => ['notebook', 'summary', lang] as const,
};

const path = (entry_id: string) => ({ params: { path: { entry_id } } });

export async function fetchNotebook(tab: NotebookTab, order: NotebookOrder, cursor?: string) {
  const query = { page: tab, order, ...(cursor ? { cursor } : {}) };
  return unwrap(await api.GET('/api/v1/me/notebook', { params: { query } }));
}

export async function fetchNotebookSummary(lang: string) {
  const query = { lang: lang.startsWith('es') ? ('es' as const) : ('en' as const) };
  return unwrap(await api.GET('/api/v1/me/notebook/summary', { params: { query } }));
}

export async function addNotes(entries: NoteCreate[]) {
  return unwrap(await api.POST('/api/v1/me/notebook', { body: { entries } })).items;
}

export async function patchNote(id: string, body: NotePatch) {
  return unwrap(await api.PATCH('/api/v1/me/notebook/{entry_id}', { ...path(id), body }));
}

export async function startNote(id: string, body: NoteStart) {
  return unwrap(await api.POST('/api/v1/me/notebook/{entry_id}/start', { ...path(id), body }));
}

export async function closeNote(id: string) {
  return unwrap(await api.POST('/api/v1/me/notebook/{entry_id}/close', path(id)));
}

export async function reopenNote(id: string) {
  return unwrap(await api.POST('/api/v1/me/notebook/{entry_id}/reopen', path(id)));
}

export async function deleteNote(id: string) {
  unwrap(await api.DELETE('/api/v1/me/notebook/{entry_id}', path(id)));
}

/** Add a screenshot or a photo to an entry. */
export async function addNoteImage(id: string, file: File) {
  const body = new FormData();
  body.append('file', file);
  return unwrap(
    await api.POST('/api/v1/me/notebook/{entry_id}/images', {
      ...path(id),
      // openapi-fetch sends FormData as is.
      body: body as never,
    }),
  );
}
