import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { OrcaWorkerApi } from 'orca/worker';
import type { Opened } from '../protocol';

const EXTENSION = '.radicle-board';
const FILE = `radicle${EXTENSION}`;

/** Orca opens a plugin's tab from a file of a workspace, so the board has one. The file is empty:
 * the views live in the plugin's own storage, and any board file opens the same board. */
export async function openBoard(
  { host }: Pick<OrcaWorkerApi, 'host'>,
  { create }: { create: boolean },
): Promise<Opened> {
  const here = await host.call('workspace.readContext', {});
  const { workspaces } = await host.call('workspace.list', {});
  const workspace = workspaces.find(({ id }) => id === here?.workspaceId);
  if (!workspace) return { state: 'nowhere', workspace: '' };
  const { id, name, path: folder, hostId } = workspace;
  if (hostId && hostId !== 'local') return { state: 'remote', workspace: name };

  const files = await readdir(folder);
  let file = files.find((f) => f.toLowerCase().endsWith(EXTENSION) && f.length > EXTENSION.length);
  if (!file) {
    if (!create) return { state: 'asking', workspace: name };
    await writeFile(join(folder, FILE), '', { flag: 'wx' });
    file = FILE;
  }
  await host.call('editor.open', { workspaceId: id, path: file });
  return { state: 'opened', workspace: name };
}
