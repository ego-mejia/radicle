// The UI block kit (RAD-177): the blocks Docs pages and the views in the chat are made of,
// each with its JSON Schema and an example in the reader's language.

import type { BlockGroup, KitEntry } from '../../components/blocks/types';
import { api, unwrap } from './client';

export type Kit = { groups: BlockGroup[]; items: KitEntry[] };

export const viewBlockKeys = { kit: (lang: string) => ['view-blocks', lang] as const };

export async function fetchViewBlocks(lang: string): Promise<Kit> {
  const query = { lang: lang.startsWith('es') ? ('es' as const) : ('en' as const) };
  // The server checks each block against these schemas; the types say what they hold.
  return unwrap(await api.GET('/api/v1/view-blocks', { params: { query } })) as unknown as Kit;
}
