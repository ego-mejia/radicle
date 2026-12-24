import type { Point } from '../../../components/canvas/viewport';

export const GATES = ['automatic', 'agent', 'human'] as const;
export type Gate = (typeof GATES)[number];

/** A flow as the server stores it (services/flow_graph.py). */
export type Stage = {
  key: string;
  name: string;
  role: string | null;
  agent: string | null;
  gate: Gate;
  deliverable: string;
  instructions: string;
  skills: string[];
  budget: { minutes: number | null; tokens: number | null };
  max_minutes: number | null;
  position: Point;
  ports: { in: string[]; out: string[] };
};
export type Edge = {
  from: string;
  to: string;
  port: string;
  when: string | null;
  max_loops: number | null;
};
export type Definition = { start: string; stages: Stage[]; edges: Edge[] };

export const OUT = 'out';
export const LOOPS = 3;

export const stageOf = (d: Definition, key: string | null) => d.stages.find((s) => s.key === key);
export const waysOut = (d: Definition, key: string) => d.edges.filter((e) => e.from === key);

/** `base`, or `base 2`, `base 3`... when it is taken. Compares like the server: no case. */
export function unique(base: string, taken: string[]): string {
  const used = new Set(taken.map((x) => x.toLowerCase()));
  let name = base;
  for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} ${n}`;
  return name;
}

/** A key or slug from a name: lowercase letters and numbers joined by dashes. */
export function slugify(name: string, max = 40): string {
  const plain = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const slug = plain.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return slug.slice(0, max).replace(/^-+|-+$/g, '');
}

export function newStage(d: Definition, name: string, fields: Partial<Stage> = {}): Stage {
  const own = unique(
    name,
    d.stages.map((s) => s.name),
  );
  const base = slugify(own, 34) || 'step';
  const keys = new Set(d.stages.map((s) => s.key));
  let key = base;
  for (let n = 2; keys.has(key); n++) key = `${base}-${n}`;
  return {
    key,
    name: own,
    role: null,
    agent: null,
    gate: 'automatic',
    deliverable: '',
    instructions: '',
    skills: [],
    budget: { minutes: null, tokens: null },
    max_minutes: null,
    position: { x: 0, y: 0 },
    ports: { in: ['in'], out: [OUT] },
    ...fields,
  };
}

const mapStage = (d: Definition, key: string, change: (s: Stage) => Stage): Definition => ({
  ...d,
  stages: d.stages.map((s) => (s.key === key ? change(s) : s)),
});

export function patchStage(d: Definition, key: string, patch: Partial<Stage>): Definition {
  return mapStage(d, key, (s) => ({ ...s, ...patch }));
}

export function patchEdge(d: Definition, index: number, patch: Partial<Edge>): Definition {
  return { ...d, edges: d.edges.map((e, i) => (i === index ? { ...e, ...patch } : e)) };
}

/** Gives a limit to the connections that close a loop without one, found the way the server
 * finds them: walking from the start. */
export function withLimits(d: Definition): Definition {
  const closing = new Set<Edge>();
  const reached = new Set<string>();
  const path = new Set<string>();
  const visit = (key: string) => {
    reached.add(key);
    path.add(key);
    for (const e of waysOut(d, key)) {
      if (path.has(e.to) && !e.max_loops) closing.add(e);
      if (!reached.has(e.to)) visit(e.to);
    }
    path.delete(key);
  };
  for (const s of [d.start, ...d.stages.map((x) => x.key)]) if (!reached.has(s)) visit(s);
  if (!closing.size) return d;
  return { ...d, edges: d.edges.map((e) => (closing.has(e) ? { ...e, max_loops: LOOPS } : e)) };
}

/** Joins a way out to a stage. With several ways out each says when it is taken: its port's
 * name, or `option` with a number. The same connection twice, or to itself, changes nothing. */
export function connect(
  d: Definition,
  from: string,
  port: string,
  to: string,
  option: string,
): Definition {
  const stage = stageOf(d, from);
  if (!stage || from === to || !stageOf(d, to)) return d;
  const ways = waysOut(d, from);
  if (ways.some((e) => e.to === to && e.port === port)) return d;
  const labels = ways.flatMap((e) => (e.when ? [e.when] : []));
  const free = !labels.some((l) => l.toLowerCase() === port.toLowerCase());
  let when: string | null = null;
  if (stage.ports.out.length > 1 && free) when = port;
  else if (ways.length) when = unique(`${option} ${ways.length + 1}`, labels);
  return withLimits({ ...d, edges: [...d.edges, { from, to, port, when, max_loops: null }] });
}

export function disconnect(d: Definition, index: number): Definition {
  return { ...d, edges: d.edges.filter((_, i) => i !== index) };
}

/** Without the stage. When it only had one way out, what came to it goes on to the next. */
export function removeStage(d: Definition, key: string): Definition {
  if (d.stages.length < 2) return d;
  const ways = waysOut(d, key);
  const next = ways.length === 1 ? ways[0]!.to : null;
  const edges: Edge[] = [];
  for (const e of d.edges) {
    if (e.from === key) continue;
    if (e.to !== key) {
      edges.push(e);
      continue;
    }
    const repeats = d.edges.some((x) => x.from === e.from && x.to === next && x.port === e.port);
    if (next && next !== e.from && !repeats) edges.push({ ...e, to: next });
  }
  const stages = d.stages.filter((s) => s.key !== key);
  const start = d.start === key ? (next ?? stages[0]!.key) : d.start;
  return withLimits({ start, stages, edges });
}

/** A way out with another name; its connections follow it. */
export function renamePort(d: Definition, key: string, port: string, name: string): Definition {
  const said = (when: string | null) => (when === port ? name : when);
  return {
    ...mapStage(d, key, (s) => ({
      ...s,
      ports: { ...s.ports, out: s.ports.out.map((p) => (p === port ? name : p)) },
    })),
    edges: d.edges.map((e) =>
      e.from === key && e.port === port ? { ...e, port: name, when: said(e.when) } : e,
    ),
  };
}

/** One more way out. The first time, the plain one gets a name too. */
export function addPort(d: Definition, key: string, option: string): Definition {
  const stage = stageOf(d, key);
  if (!stage || stage.ports.out.length >= 8) return d;
  let next = d;
  if (stage.ports.out.length === 1 && stage.ports.out[0] === OUT) {
    next = renamePort(d, key, OUT, `${option} 1`);
    next = {
      ...next,
      edges: next.edges.map((e) => (e.from === key && !e.when ? { ...e, when: e.port } : e)),
    };
  }
  const out = stageOf(next, key)!.ports.out;
  const name = unique(`${option} ${out.length + 1}`, out);
  return mapStage(next, key, (s) => ({ ...s, ports: { ...s.ports, out: [...out, name] } }));
}

/** Without that way out and its connections. The last one left needs no name. */
export function removePort(d: Definition, key: string, port: string): Definition {
  const stage = stageOf(d, key);
  if (!stage || stage.ports.out.length < 2) return d;
  const out = stage.ports.out.filter((p) => p !== port);
  const next = {
    ...mapStage(d, key, (s) => ({ ...s, ports: { ...s.ports, out } })),
    edges: d.edges.filter((e) => e.from !== key || e.port !== port),
  };
  if (out.length > 1) return next;
  const plain = renamePort(next, key, out[0]!, OUT);
  const one = waysOut(plain, key).length === 1;
  return {
    ...plain,
    edges: plain.edges.map((e) => (e.from === key && one ? { ...e, when: null } : e)),
  };
}
