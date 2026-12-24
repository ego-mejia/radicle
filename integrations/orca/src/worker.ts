/** Orca runs this file in its own Node process. Pages have no network, so everything they know
 * about Radicle comes from here. */
import type { OrcaWorkerApi } from 'orca/worker';
import { decide, listApprovals } from './worker/approvals';
import { answer, type Connection } from './worker/client';
import { connect, connection, disconnect, getSession } from './worker/session';
import { getTicket, listProjects, listTickets } from './worker/tickets';
import { getWaves, listMilestones } from './worker/waves';

export default function activate(orca: OrcaWorkerApi): void {
  const connected = <T>(work: (connection: Connection) => Promise<T>) =>
    answer(async () => work(await connection(orca)));

  orca.panels.handle('session.get', () => answer(() => getSession(orca)));
  orca.panels.handle('session.connect', (input) => answer(() => connect(orca, input)));
  orca.panels.handle('session.disconnect', () => answer(() => disconnect(orca)));

  orca.panels.handle('projects.list', () => connected(listProjects));
  orca.panels.handle('tickets.list', (query) => connected((c) => listTickets(c, query)));
  orca.panels.handle('ticket.get', ({ key }) => connected((c) => getTicket(c, key)));
  orca.panels.handle('milestones.list', ({ project }) =>
    connected((c) => listMilestones(c, project)),
  );
  orca.panels.handle('milestone.waves', ({ project, name }) =>
    connected((c) => getWaves(c, project, name)),
  );

  orca.panels.handle('approvals.list', () => connected(listApprovals));
  orca.panels.handle('approvals.decide', (decision) => connected((c) => decide(c, decision)));
}
