import type {
  Category,
  Priority,
  Project,
  Status,
  Ticket,
  TicketDetail,
  TicketGroup,
  TicketQuery,
  TicketRef,
} from '../protocol';
import { call, type Connection } from './client';

const CATEGORIES: Category[] = ['in_progress', 'todo', 'done'];
/** What fits a sidebar; the rest is one press away in Radicle. */
const PER_GROUP = 25;
const DESCRIPTION_MAX = 1200;

type Page<T> = { items: T[]; next_cursor: string | null };

type ProjectOut = { key: string; name: string; open_tickets: number };

type TicketOut = {
  key: string;
  title: string;
  status: Status;
  priority: Priority;
  area: string | null;
  blocked: boolean;
};

type LinkOut = {
  label: string;
  ticket: { key: string | null; title: string | null; status: Status | null };
};

export type DetailOut = TicketOut & {
  project: string;
  milestone: string | null;
  wave?: number | null;
  assignee: { display_name: string } | null;
  estimate_hours: number | null;
  agent_minutes?: number | null;
  agent_minutes_max?: number | null;
  description_md: string;
  tags?: string[];
  checklist: { text: string; checked: boolean }[];
  links: LinkOut[];
};

/** Every page of a list, up to a sane number of them. */
export async function everything<T>(connection: Connection, path: string): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 10; page += 1) {
    const next: Page<T> = await call<Page<T>>(
      connection,
      cursor
        ? `${path}${path.includes('?') ? '&' : '?'}cursor=${encodeURIComponent(cursor)}`
        : path,
    );
    items.push(...next.items);
    cursor = next.next_cursor;
    if (!cursor) break;
  }
  return items;
}

export const statusOf = ({ name, category }: Status): Status => ({ name, category });

export async function listProjects(connection: Connection): Promise<Project[]> {
  const projects = await everything<ProjectOut>(connection, '/projects');
  return projects
    .map(({ key, name, open_tickets }) => ({ key, name, open: open_tickets }))
    .sort((a, b) => b.open - a.open);
}

const quoted = (value: string) => `"${value.replace(/["\\]/g, '\\$&')}"`;

/** The RQL of one group. A key (`RAD-12`) finds that ticket; anything else, the titles that say
 * it and the texts that mention it. */
export function groupQuery(query: TicketQuery, category: Category): string {
  const { project, filter } = query;
  const text = query.text.trim();
  const parts = [`category = ${category}`];
  if (project) parts.push(`project = ${quoted(project)}`);
  if (filter === 'blocked') parts.push('blocked = true');
  if (filter === 'mine') parts.push('assignee = currentUser()');
  if (/^[a-z][a-z0-9]*-\d+$/i.test(text)) parts.push(`key = ${text.toUpperCase()}`);
  else if (text) parts.push(`(title ~ ${quoted(text)} OR text ~ ${quoted(text)})`);
  return `${parts.join(' AND ')} ORDER BY priority DESC, updated DESC`;
}

const ticketOf = (t: TicketOut): Ticket => ({
  key: t.key,
  title: t.title,
  status: statusOf(t.status),
  priority: t.priority,
  area: t.area,
  blocked: t.blocked && t.status.category !== 'done',
});

export async function listTickets(
  connection: Connection,
  query: TicketQuery,
): Promise<TicketGroup[]> {
  const { filter } = query;
  const wanted = CATEGORIES.filter((category) => {
    if (filter === 'blocked') return category !== 'done';
    return filter === 'all' || filter === 'mine' || filter === category;
  });
  return Promise.all(
    wanted.map(async (category) => {
      const params = new URLSearchParams({
        q: groupQuery(query, category),
        limit: String(PER_GROUP),
      });
      const page = await call<{ items: TicketOut[]; total: number }>(
        connection,
        `/tickets?${params}`,
      );
      return { category, total: page.total, items: page.items.map(ticketOf) };
    }),
  );
}

/** Markdown as the plain text of a small preview. */
export function plainText(markdown: string): string {
  const text = markdown
    .replace(/```[\s\S]*?```/g, '')
    .replace(/^:::?.*$/gm, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>)\s+/gm, '')
    .replace(/^(\s*)[-*]\s+(\[[ xX]\]\s+)?/gm, '$1• ')
    .replace(/(\*\*|__|`)/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text.length > DESCRIPTION_MAX
    ? `${text.slice(0, DESCRIPTION_MAX).replace(/\s+\S*$/, '')}…`
    : text;
}

/** The other end of the links that say `label`. Tickets this person may not see are left out. */
function linked(links: LinkOut[], label: string): TicketRef[] {
  return links.flatMap((link) => {
    const { key, title, status } = link.ticket;
    if (link.label !== label || !key || !title || !status) return [];
    return [{ key, title, status: statusOf(status) }];
  });
}

export async function getTicket(connection: Connection, key: string): Promise<TicketDetail> {
  const t = await call<DetailOut>(connection, `/tickets/${encodeURIComponent(key)}`);
  return {
    ...ticketOf(t),
    project: t.project,
    milestone: t.milestone,
    // Radicle before 0.2.0 does not know about waves nor agents' minutes.
    wave: t.wave ?? null,
    assignee: t.assignee?.display_name ?? null,
    hours: t.estimate_hours,
    minutes: t.agent_minutes ?? null,
    minutesMax: t.agent_minutes_max ?? null,
    description: plainText(t.description_md),
    checklist: t.checklist.map(({ text, checked }) => ({ text, checked })),
    waitsFor: linked(t.links, 'is blocked by'),
    unblocks: linked(t.links, 'blocks'),
  };
}
