import { rqlValue } from '../../../lib/rql';
import { searchTickets } from '../../../services/api/tickets';
import type { Option } from '../components/PickDialog';

/** The tickets of the project that match a key, a number or words. */
export async function findTickets(project: string, text: string): Promise<Option[]> {
  const number = /^(?:[a-z][a-z0-9]*-)?(\d+)$/i.exec(text)?.[1];
  const about = number
    ? `key = ${project}-${number}`
    : text
      ? `project = ${project} AND text ~ ${rqlValue(text)}`
      : `project = ${project} AND category != done ORDER BY updated DESC`;
  const { items } = await searchTickets(about, undefined, 12);
  return items.map((ticket) => ({ id: ticket.key, label: ticket.key, title: ticket.title }));
}
