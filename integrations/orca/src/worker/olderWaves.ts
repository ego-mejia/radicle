import type { Load, Waves, WaveTicket } from '../protocol';
import { call, type Connection } from './client';
import { everything, statusOf, type DetailOut } from './tickets';

/** The waves of a milestone in a Radicle older than 0.2.0, which does not tell them. They follow
 * the same rules (ADR 0061), from what that Radicle does have: which ticket blocks which, and a
 * tag like `wave-3` or `ola-3` where someone planned the wave by hand. */

const AT_ONCE = 8;

type Placed = WaveTicket & { wave: number };

/** The wave someone gave it with a tag. */
export function plannedWave(tags: string[]): number | null {
  const [found] = tags.flatMap((tag) => /^(?:wave|ola)-([1-9]\d?)$/i.exec(tag)?.[1] ?? []);
  return found ? Number(found) : null;
}

/** The wave it was put in; the rest go one wave after the last ticket of the milestone they wait
 * for. Links that go around in a circle are cut where they close. */
export function place(
  waiting: Map<string, string[]>,
  planned: Map<string, number> = new Map(),
): Map<string, number> {
  const waves = new Map(planned);
  const waveOf = (key: string, path: string[]): number => {
    const known = waves.get(key);
    if (known) return known;
    const here = [...path, key];
    const blockers = waiting.get(key) ?? [];
    const found =
      1 + Math.max(0, ...blockers.filter((b) => !here.includes(b)).map((b) => waveOf(b, here)));
    // Inside a circle the number is right for this path only.
    if (!blockers.some((b) => path.includes(b))) waves.set(key, found);
    return found;
  };
  for (const key of waiting.keys()) waves.set(key, waveOf(key, []));
  return waves;
}

/** Before Radicle had a field for them, estimates left the minutes in a line of the description. */
export function minutesIn(description: string): [likely: number, most: number] | null {
  const found =
    /^(?:Con agentes|With agents): ~(\d+) min(?: \((?:hasta|up to) (\d+)(?: min)?\))?/im.exec(
      description,
    );
  return found ? [Number(found[1]), Number(found[2] ?? found[1])] : null;
}

/** The tickets of a wave run at the same time, so it lasts as long as its slowest one. */
function loadOf(tickets: WaveTicket[]): Load {
  const timed = tickets.filter((t) => t.minutes !== null);
  return {
    tickets: tickets.length,
    done: tickets.filter((t) => t.status.category === 'done').length,
    hours: tickets.reduce((sum, t) => sum + (t.hours ?? 0), 0),
    minutes: timed.length ? Math.max(...timed.map((t) => t.minutes ?? 0)) : null,
    minutesMax: timed.length ? Math.max(...timed.map((t) => t.minutesMax ?? 0)) : null,
  };
}

function totalOf(loads: Load[]): Load {
  const sum = (of: (load: Load) => number) => loads.reduce((all, load) => all + of(load), 0);
  const timed = loads.some((load) => load.minutes !== null);
  return {
    tickets: sum((load) => load.tickets),
    done: sum((load) => load.done),
    hours: sum((load) => load.hours),
    minutes: timed ? sum((load) => load.minutes ?? 0) : null,
    minutesMax: timed ? sum((load) => load.minutesMax ?? 0) : null,
  };
}

async function details(connection: Connection, keys: string[]): Promise<DetailOut[]> {
  const out: DetailOut[] = [];
  for (let from = 0; from < keys.length; from += AT_ONCE) {
    const some = keys.slice(from, from + AT_ONCE);
    out.push(
      ...(await Promise.all(some.map((key) => call<DetailOut>(connection, `/tickets/${key}`)))),
    );
  }
  return out;
}

/** The furthest wave with something under way; if nobody works on any, the first with work left. */
function currentWave(groups: { number: number; load: Load; tickets: WaveTicket[] }[]) {
  const started = groups.filter((g) => g.tickets.some((t) => t.status.category === 'in_progress'));
  return started.at(-1) ?? groups.find(({ load }) => load.done < load.tickets);
}

const numberOf = (key: string) => Number(key.split('-').at(-1));

export async function wavesFromTickets(
  connection: Connection,
  project: string,
  milestone: string,
): Promise<Waves> {
  const quoted = milestone.replace(/["\\]/g, '\\$&');
  const q = `project = "${project}" AND milestone = "${quoted}"`;
  const listed = await everything<{ key: string }>(
    connection,
    `/tickets?${new URLSearchParams({ q, limit: '100' })}`,
  );
  const keys = listed.map(({ key }) => key).sort((a, b) => numberOf(a) - numberOf(b));
  const tickets = await details(connection, keys);

  const waiting = new Map(
    tickets.map((t) => [
      t.key,
      t.links.flatMap(({ label, ticket }) =>
        label === 'is blocked by' && ticket.key && keys.includes(ticket.key) ? [ticket.key] : [],
      ),
    ]),
  );
  const planned = tickets.flatMap(({ key, tags }): [string, number][] => {
    const wave = plannedWave(tags ?? []);
    return wave ? [[key, wave]] : [];
  });
  const waves = place(waiting, new Map(planned));
  const placed = tickets.map((t): Placed => {
    const [minutes, minutesMax] = minutesIn(t.description_md) ?? [null, null];
    return {
      wave: waves.get(t.key) ?? 1,
      key: t.key,
      title: t.title,
      status: statusOf(t.status),
      hours: t.estimate_hours,
      minutes,
      minutesMax,
      waitsFor: waiting.get(t.key) ?? [],
    };
  });

  const numbers = [...new Set(waves.values())].sort((a, b) => a - b);
  const groups = numbers.map((number) => {
    const mine = placed.filter((t) => t.wave === number).map(({ wave: _, ...ticket }) => ticket);
    return { number, load: loadOf(mine), tickets: mine };
  });
  const current = currentWave(groups)?.number;
  return {
    project,
    milestone,
    total: totalOf(groups.map(({ load }) => load)),
    waves: groups.map((wave) => ({ ...wave, current: wave.number === current })),
  };
}
