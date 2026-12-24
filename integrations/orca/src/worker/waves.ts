import type { Load, Milestone, Status, Waves } from '../protocol';
import { call, RadicleError, type Connection } from './client';
import { wavesFromTickets } from './olderWaves';
import { everything, listProjects, statusOf } from './tickets';

type MilestoneOut = {
  name: string;
  target_date: string | null;
  counts: { todo: number; in_progress: number; done: number };
};

type LoadOut = {
  tickets: number;
  done: number;
  hours: number;
  minutes: number | null;
  minutes_max: number | null;
};

type WavesOut = {
  project: string;
  milestone: string;
  total: LoadOut;
  waves: {
    wave: number;
    current: boolean;
    load: LoadOut;
    tickets: {
      key: string;
      title: string;
      status: Status;
      hours: number | null;
      minutes: number | null;
      minutes_max: number | null;
      blocked_by: string[];
    }[];
  }[];
};

const loadOf = (load: LoadOut): Load => ({
  tickets: load.tickets,
  done: load.done,
  hours: load.hours,
  minutes: load.minutes,
  minutesMax: load.minutes_max,
});

export async function listMilestones(
  connection: Connection,
  project: string | null,
): Promise<Milestone[]> {
  const keys = project ? [project] : (await listProjects(connection)).map((p) => p.key);
  const lists = await Promise.all(
    keys.map(async (key) => {
      const path = `/projects/${encodeURIComponent(key)}/milestones?status=open`;
      return (await everything<MilestoneOut>(connection, path)).map((m) => ({
        project: key,
        name: m.name,
        target: m.target_date,
        done: m.counts.done,
        active: m.counts.in_progress,
        total: m.counts.todo + m.counts.in_progress + m.counts.done,
      }));
    }),
  );
  return lists.flat();
}

export async function getWaves(
  connection: Connection,
  project: string,
  name: string,
): Promise<Waves> {
  const path = `/projects/${encodeURIComponent(project)}/milestones/${encodeURIComponent(name)}/waves`;
  let out: WavesOut;
  try {
    out = await call<WavesOut>(connection, path);
  } catch (error) {
    const older = error instanceof RadicleError && error.problem.kind === 'older';
    if (older) return wavesFromTickets(connection, project, name);
    throw error;
  }
  return {
    project: out.project,
    milestone: out.milestone,
    total: loadOf(out.total),
    waves: out.waves.map((wave) => ({
      number: wave.wave,
      current: wave.current,
      load: loadOf(wave.load),
      tickets: wave.tickets.map((t) => ({
        key: t.key,
        title: t.title,
        status: statusOf(t.status),
        hours: t.hours,
        minutes: t.minutes,
        minutesMax: t.minutes_max,
        waitsFor: t.blocked_by,
      })),
    })),
  };
}
