import { api, unwrap } from './client';
import type { FolioNode } from './folio';
import type { components } from './schema';

type S = components['schemas'];
export type Cleanup = S['CleanupOut'];
export type CleanupChange = S['CleanupChangeOut'];
export type CleanupScan = S['CleanupScanOut'];
export type CleanupRewrite = S['CleanupRewriteOut'];
export type FolioTrashed = S['TrashedOut'];

// Under ['folio']: moving or restoring a page refreshes them with the rest.
export const cleanupKeys = {
  pending: ['folio', 'cleanups', 'pending'] as const,
  space: (space: string) => ['folio', 'cleanups', 'space', space] as const,
  scan: (space: string) => ['folio', 'cleanups', 'scan', space] as const,
  rewrite: (id: string, index: number) => ['folio', 'cleanups', id, index] as const,
  trash: (space: string) => ['folio', 'spaces', space, 'trash'] as const,
};

const plan = (id: string) => ({ params: { path: { plan_id: id } } });

/** The plans that wait for you to decide (RAD-195). */
export async function fetchPendingCleanups(): Promise<Cleanup[]> {
  const query = { status: 'pending' as const, limit: 100 };
  const { items } = unwrap(await api.GET('/api/v1/folio/cleanups', { params: { query } }));
  return items.filter((p) => p.can_decide);
}

export async function fetchCleanups(space: string): Promise<Cleanup[]> {
  const params = { query: { space } };
  const { items } = unwrap(await api.GET('/api/v1/folio/cleanups', { params }));
  return items.filter((p) => p.status !== 'superseded');
}

/** What stands out in the space and what reviewing it costs. */
export async function fetchCleanupScan(space: string): Promise<CleanupScan> {
  return unwrap(
    await api.GET('/api/v1/folio/spaces/{key}/cleanup-scan', { params: { path: { key: space } } }),
  );
}

/** What a merge writes in the page that stays, against what it says now. */
export async function fetchCleanupRewrite(id: string, index: number): Promise<CleanupRewrite> {
  return unwrap(
    await api.GET('/api/v1/folio/cleanups/{plan_id}/changes/{index}', {
      params: { path: { plan_id: id, index } },
    }),
  );
}

export async function applyCleanup(id: string, changes: number[]): Promise<Cleanup> {
  return unwrap(
    await api.POST('/api/v1/folio/cleanups/{plan_id}/apply', { ...plan(id), body: { changes } }),
  );
}

export async function discardCleanup(id: string): Promise<Cleanup> {
  return unwrap(
    await api.POST('/api/v1/folio/cleanups/{plan_id}/discard', { ...plan(id), body: {} }),
  );
}

export async function undoCleanup(id: string): Promise<Cleanup> {
  return unwrap(await api.POST('/api/v1/folio/cleanups/{plan_id}/undo', plan(id)));
}

export async function fetchTrash(space: string): Promise<FolioTrashed[]> {
  return unwrap(
    await api.GET('/api/v1/folio/spaces/{key}/trash', { params: { path: { key: space } } }),
  ).items;
}

const node = (id: string) => ({ params: { path: { node_id: id } } });

/** Send a page to its space's trash, with everything inside it. */
export async function trashNode(id: string): Promise<void> {
  unwrap(await api.DELETE('/api/v1/folio/nodes/{node_id}', node(id)));
}

export async function restoreNode(id: string): Promise<FolioNode> {
  return unwrap(await api.POST('/api/v1/folio/nodes/{node_id}/restore', node(id)));
}
