import { waysOut, type Definition } from './definition';

export const MAX_STAGES = 28;
/** The statuses every flow gets around its stages. */
const RESERVED = ['to do', 'done'];

export type ProblemCode =
  | 'noName'
  | 'sameName'
  | 'reservedName'
  | 'nobody'
  | 'agentGone'
  | 'skillGone'
  | 'loose'
  | 'openPort'
  | 'noWhen'
  | 'sameWhen'
  | 'neverEnds'
  | 'tooMany';

export type Problem = {
  code: ProblemCode;
  /** The stage to look at; none when it is about the whole flow. */
  stage?: string;
  /** What to fill in its text. */
  what?: string;
  /** The server would not store it. The rest only stop it from being published. */
  blocks: boolean;
};

type Known = { agents?: string[]; skills?: string[] };

/** What is missing, in the order of the stages, so the person can fix it before saving. The
 * server checks again and has the last word (flow_graph.check). */
export function check(d: Definition, known: Known = {}): Problem[] {
  const found: Problem[] = [];
  const add = (code: ProblemCode, stage?: string, what?: string, blocks = true) =>
    found.push({ code, stage, what, blocks });
  const reached = reach(d);
  const names = new Set<string>();
  for (const s of d.stages) {
    const name = s.name.trim().toLowerCase();
    if (!name) add('noName', s.key);
    else if (RESERVED.includes(name)) add('reservedName', s.key, s.name);
    else if (names.has(name)) add('sameName', s.key, s.name);
    names.add(name);
    if (!s.agent && !s.role?.trim()) add('nobody', s.key);
    if (s.agent && known.agents && !known.agents.includes(s.agent))
      add('agentGone', s.key, s.agent);
    for (const skill of s.skills)
      if (known.skills && !known.skills.includes(skill)) add('skillGone', s.key, skill);
    if (!reached.has(s.key)) add('loose', s.key);
    const ways = waysOut(d, s.key);
    if (ways.length > 1) {
      const said = ways.map((e) => e.when?.trim().toLowerCase() ?? '');
      const labels = said.filter(Boolean);
      if (said.length - labels.length > 1) add('noWhen', s.key);
      if (new Set(labels).size < labels.length) add('sameWhen', s.key);
    }
    // An agent that chose it would have nowhere to go.
    if (s.ports.out.length > 1)
      for (const port of s.ports.out)
        if (!ways.some((e) => e.port === port)) add('openPort', s.key, port, false);
  }
  if (d.stages.every((s) => !reached.has(s.key) || waysOut(d, s.key).length)) add('neverEnds');
  if (d.stages.length > MAX_STAGES) add('tooMany', undefined, String(MAX_STAGES));
  return found;
}

function reach(d: Definition): Set<string> {
  const reached = new Set([d.start]);
  for (const key of reached) for (const e of waysOut(d, key)) reached.add(e.to);
  return reached;
}
