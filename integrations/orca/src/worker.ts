/** Orca runs this file in its own Node process. Pages have no network, so everything they know
 * about Radicle comes from here. */
import type { OrcaWorkerApi } from 'orca/worker';
import { answer } from './worker/client';
import { connect, disconnect, getSession } from './worker/session';

export default function activate(orca: OrcaWorkerApi): void {
  orca.panels.handle('session.get', () => answer(() => getSession(orca)));
  orca.panels.handle('session.connect', (input) => answer(() => connect(orca, input)));
  orca.panels.handle('session.disconnect', () => answer(() => disconnect(orca)));
}
