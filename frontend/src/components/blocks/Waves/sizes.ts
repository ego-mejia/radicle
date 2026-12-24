import type { Wave } from '../types';

/** The size every ticket's bar is measured against, across all the waves. */
export const largest = (waves: Pick<Wave, 'tickets'>[]) =>
  Math.max(...waves.flatMap((w) => w.tickets.map((ticket) => ticket.size ?? 0)), 0) || 1;
