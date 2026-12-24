import { api, unwrap } from './client';
import type { components } from './schema';

export type SearchModels = components['schemas']['EmbeddingModelsOut'];
export type SearchModel = components['schemas']['EmbeddingModelOut'];
export type ModelTrial = components['schemas']['TrialOut'];

export const searchModelKeys = { all: ['admin', 'embeddings'] as const };

const on = (id: string) => ({ params: { path: { model_id: id } } });

/** The local search models (RAD-203): the catalog with each one's state here. */
export async function fetchSearchModels() {
  return unwrap(await api.GET('/api/v1/admin/embeddings'));
}

export async function downloadSearchModel(id: string) {
  return unwrap(await api.POST('/api/v1/admin/embeddings/{model_id}/download', on(id)));
}

export async function activateSearchModel(id: string) {
  return unwrap(await api.POST('/api/v1/admin/embeddings/{model_id}/activate', on(id)));
}

export async function deleteSearchModel(id: string) {
  unwrap(await api.DELETE('/api/v1/admin/embeddings/{model_id}', on(id)));
}

/** Let this computer's Ollama run search models, or stop (RAD-216). */
export async function setOllama(body: components['schemas']['OllamaIn']) {
  return unwrap(await api.PUT('/api/v1/admin/embeddings/ollama', { body }));
}

/** Rank the docs by description with a downloaded model, before switching to it. */
export async function trySearchModel(model: string, q: string, limit = 5) {
  return unwrap(await api.POST('/api/v1/folio/search/try', { body: { model, q, limit } }));
}
