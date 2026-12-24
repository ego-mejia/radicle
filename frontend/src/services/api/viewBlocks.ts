// The UI block kit (RAD-177): the blocks Docs pages and the views in the chat are made of,
// each with its JSON Schema and an example in the reader's language.

import type { BlockGroup, KitEntry } from '../../components/blocks/types';
import { api, unwrap } from './client';

export type Kit = { groups: BlockGroup[]; items: KitEntry[] };

export const viewBlockKeys = {
  kit: (lang: string) => ['view-blocks', lang] as const,
  project: (key: string, lang: string) => ['view-blocks', lang, key] as const,
};

const language = (lang: string) => (lang.startsWith('es') ? ('es' as const) : ('en' as const));

export async function fetchViewBlocks(lang: string): Promise<Kit> {
  const query = { lang: language(lang) };
  // The server checks each block against these schemas; the types say what they hold.
  return unwrap(await api.GET('/api/v1/view-blocks', { params: { query } })) as unknown as Kit;
}

/** The kit drawn with what you can see of a project, with a prompt for each block (RAD-202). */
export async function fetchProjectBlocks(key: string, lang: string): Promise<Kit> {
  const params = { path: { key }, query: { lang: language(lang) } };
  return unwrap(await api.GET('/api/v1/projects/{key}/view-blocks', { params })) as unknown as Kit;
}
