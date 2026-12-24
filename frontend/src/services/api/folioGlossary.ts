import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];
export type GlossaryTerm = S['GlossaryTermOut'];
export type GlossaryStatus = GlossaryTerm['status'];
export type GlossaryTermIn = S['GlossaryTermIn'];
export type GlossaryTermPatch = S['GlossaryTermPatch'];

/** Query keys for Folio's glossary (Folio 4.6). */
export const glossaryKeys = {
  glossary: (status: GlossaryStatus) => ['folio', 'glossary', status] as const,
};

export async function fetchGlossary(status: GlossaryStatus = 'approved'): Promise<GlossaryTerm[]> {
  const query = status === 'approved' ? {} : { status };
  return unwrap(await api.GET('/api/v1/folio/glossary', { params: { query } })).items;
}

export async function createGlossaryTerm(body: GlossaryTermIn): Promise<GlossaryTerm> {
  return unwrap(await api.POST('/api/v1/folio/glossary', { body }));
}

export async function patchGlossaryTerm(
  id: string,
  body: GlossaryTermPatch,
): Promise<GlossaryTerm> {
  return unwrap(
    await api.PATCH('/api/v1/folio/glossary/{term_id}', {
      params: { path: { term_id: id } },
      body,
    }),
  );
}
