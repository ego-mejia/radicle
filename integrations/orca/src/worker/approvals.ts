import type { Approval, Decision } from '../protocol';
import { call, RadicleError, type Connection } from './client';

type AgentOut = { handle: string; display_name: string; prompts_pending: number };
type PromptOut = {
  number: number;
  status: string;
  note: string;
  proposed_by: string | null;
  created_at: string;
};
type SkillOut = {
  slug: string;
  name: string;
  latest: {
    number: number;
    status: string;
    note: string;
    created_by: string | null;
    created_at: string;
  } | null;
};
type SubmissionOut = {
  id: string;
  title: string;
  change_note: string | null;
  submitted_by: string;
  created_at: string;
};
type FlowOut = {
  ticket: string;
  title: string;
  question: string | null;
  step: {
    number: number;
    stage_name: string;
    status: string;
    summary: string;
    assignee: string | null;
    created_at: string;
    started_at: string | null;
    finished_at: string | null;
  };
};

const at = encodeURIComponent;

async function prompts(connection: Connection): Promise<Approval[]> {
  const agents = await call<AgentOut[]>(connection, '/agents');
  const lists = await Promise.all(
    agents
      .filter((agent) => agent.prompts_pending > 0)
      .map(async (agent) => {
        const path = `/agents/${at(agent.handle)}/prompt-versions`;
        const versions = await call<PromptOut[]>(connection, path);
        return versions
          .filter((v) => v.status === 'proposed')
          .map<Approval>((v) => ({
            kind: 'prompt',
            id: `prompt:${agent.handle}:${v.number}`,
            title: `${agent.display_name} · v${v.number}`,
            who: v.proposed_by,
            at: v.created_at,
            note: v.note,
            decide: { kind: 'prompt', handle: agent.handle, number: v.number },
          }));
      }),
  );
  return lists.flat();
}

async function skills(connection: Connection): Promise<Approval[]> {
  const all = await call<SkillOut[]>(connection, '/skills');
  return all.flatMap(({ slug, name, latest }) =>
    latest?.status === 'in_review'
      ? [
          {
            kind: 'skill',
            id: `skill:${slug}:${latest.number}`,
            title: `${name} · v${latest.number}`,
            who: latest.created_by,
            at: latest.created_at,
            note: latest.note,
            decide: { kind: 'skill', slug, number: latest.number },
          } satisfies Approval,
        ]
      : [],
  );
}

async function flows(connection: Connection): Promise<Approval[]> {
  const waiting = await call<FlowOut[]>(connection, '/flow-approvals');
  return waiting.map(({ ticket, question, step }) => ({
    kind: 'flow',
    id: `flow:${ticket}:${step.number}`,
    title: `${ticket} · ${step.stage_name}`,
    who: step.assignee,
    at: step.finished_at ?? step.started_at ?? step.created_at,
    note: question ?? step.summary,
    // A question needs an answer, not a yes: that is written in Radicle.
    decide: step.status === 'asking' ? null : { kind: 'flow', ticket },
  }));
}

/** Pages sent for approval, for whoever administers Docs. They are read in full before they are
 * published, so they are decided in Radicle. */
async function pages(connection: Connection): Promise<Approval[]> {
  const me = await call<{ role: string }>(connection, '/folio/me');
  if (me.role !== 'admin') return [];
  const page = await call<{ items: SubmissionOut[] }>(
    connection,
    '/folio/submissions?status=pending',
  );
  return page.items.map((s) => ({
    kind: 'docs',
    id: `docs:${s.id}`,
    title: s.title,
    who: s.submitted_by,
    at: s.created_at,
    note: s.change_note ?? '',
    decide: null,
  }));
}

/** A list this person may not see, or that their Radicle does not have yet, is empty for them;
 * any other problem is a problem. */
async function orNothing(list: Promise<Approval[]>): Promise<Approval[]> {
  try {
    return await list;
  } catch (error) {
    const kind = error instanceof RadicleError ? error.problem.kind : null;
    if (kind === 'refused' || kind === 'older') return [];
    throw error;
  }
}

/** The same things as To approve in Radicle, newest first. */
export async function listApprovals(connection: Connection): Promise<Approval[]> {
  const lists = await Promise.all(
    [prompts, skills, flows, pages].map((list) => orNothing(list(connection))),
  );
  return lists.flat().sort((a, b) => b.at.localeCompare(a.at));
}

export async function decide(
  connection: Connection,
  { target, approve, note }: Decision,
): Promise<true> {
  if (target.kind === 'flow') {
    const path = `/tickets/${at(target.ticket)}/flow-run/decide`;
    await call(connection, path, { method: 'POST', body: { approve, note } });
    return true;
  }
  const version =
    target.kind === 'prompt'
      ? `/agents/${at(target.handle)}/prompt-versions/${target.number}`
      : `/skills/${at(target.slug)}/versions/${target.number}`;
  await call(connection, `${version}/${approve ? 'approve' : 'reject'}`, { method: 'POST' });
  return true;
}
