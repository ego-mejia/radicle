import type { Agent } from '../../../services/api/agents';
import type { TicketSummary } from '../../../services/api/types';

export type Department = { name: string; agents: Agent[] };

/** Agents by department, in order of first appearance; agents with none go last. `nameOf`
 * says a department in the app's language. */
export function byDepartment(
  agents: Agent[],
  nameOf: (agent: Agent) => string = (a) => a.department,
): Department[] {
  const groups = new Map<string, Agent[]>();
  for (const agent of agents) {
    const name = nameOf(agent).trim();
    groups.set(name, [...(groups.get(name) ?? []), agent]);
  }
  const named = [...groups]
    .filter(([name]) => name)
    .map(([name, list]) => ({ name, agents: list }));
  const none = groups.get('');
  return none ? [...named, { name: '', agents: none }] : named;
}

/** The query for every open ticket of these agents, newest change first. */
export function openTicketsQuery(handles: string[]): string {
  return `assignee IN (${handles.join(', ')}) AND category != done ORDER BY updated DESC`;
}

export type Workload = { now: TicketSummary | null; open: number };

/** What each agent is on: its most recent ticket in progress, and how many it has open. */
export function workloads(tickets: TicketSummary[]): Map<string, Workload> {
  const out = new Map<string, Workload>();
  for (const ticket of tickets) {
    const handle = ticket.assignee?.handle;
    if (!handle) continue;
    const w = out.get(handle) ?? { now: null, open: 0 };
    w.open += 1;
    if (!w.now && ticket.status.category === 'in_progress') w.now = ticket;
    out.set(handle, w);
  }
  return out;
}
