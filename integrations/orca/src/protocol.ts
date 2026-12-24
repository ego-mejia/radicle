/** What the pages ask the worker and what it answers. Both sides read it from here. */

/** Why Radicle did not answer, so the page can say what to do about it. */
export type Problem =
  | { kind: 'disconnected' }
  | { kind: 'offline'; url: string }
  | { kind: 'token'; url: string }
  | { kind: 'address' }
  /** That Radicle is older than what was asked of it. */
  | { kind: 'older'; url: string }
  | { kind: 'refused'; detail: string };

export type Answer<T> = { ok: true; data: T } | { ok: false; problem: Problem };

export type Session = { url: string; handle: string; name: string; admin: boolean };

export type Category = 'todo' | 'in_progress' | 'done';
export type Priority = 'highest' | 'high' | 'medium' | 'low' | 'lowest';
export type Status = { name: string; category: Category };

export type Project = { key: string; name: string; open: number };

export type Ticket = {
  key: string;
  title: string;
  status: Status;
  priority: Priority;
  area: string | null;
  blocked: boolean;
};

/** Tickets of one category: the first ones, and how many there are. */
export type TicketGroup = { category: Category; total: number; items: Ticket[] };
export type TicketFilter = 'all' | Category | 'blocked' | 'mine';
export type TicketQuery = { project: string | null; filter: TicketFilter; text: string };

export type TicketRef = { key: string; title: string; status: Status };

export type TicketDetail = Ticket & {
  project: string;
  milestone: string | null;
  wave: number | null;
  assignee: string | null;
  hours: number | null;
  minutes: number | null;
  minutesMax: number | null;
  /** Plain text, cut to a few paragraphs. */
  description: string;
  checklist: { text: string; checked: boolean }[];
  waitsFor: TicketRef[];
  unblocks: TicketRef[];
};

export type Milestone = {
  project: string;
  name: string;
  target: string | null;
  done: number;
  /** Tickets someone is working on. */
  active: number;
  total: number;
};

/** How long some tickets take: minutes with agents, and hours by hand. */
export type Load = {
  tickets: number;
  done: number;
  hours: number;
  minutes: number | null;
  minutesMax: number | null;
};

export type WaveTicket = TicketRef & {
  hours: number | null;
  minutes: number | null;
  minutesMax: number | null;
  waitsFor: string[];
};

export type Wave = { number: number; current: boolean; load: Load; tickets: WaveTicket[] };
export type Waves = { project: string; milestone: string; total: Load; waves: Wave[] };

/** A piece of work: a branch, or a pull request that is already in the base. */
export type Part = { state: 'merged' | 'ready' | 'working'; name: string };

export type BranchRow = {
  /** The ticket its messages or its branch name; null when they name none. */
  key: string | null;
  title: string;
  branch: string;
  parts: Part[];
  added: number;
  removed: number;
};

/** The branches on top of one; a null base is the trunk. */
export type BranchGroup = { base: string | null; rows: BranchRow[] };

export type Branches = {
  kind: 'branches';
  repository: string;
  trunk: string;
  prs: number;
  groups: BranchGroup[];
};

/** What git says of the folder on screen in Orca, or why it says nothing. */
export type Repository = Branches | { kind: 'nowhere' | 'remote' | 'none' };

/** What a yes or a no goes to. Prompts and skills take it from whoever administers Radicle. */
export type DecisionTarget =
  | { kind: 'prompt'; handle: string; number: number }
  | { kind: 'skill'; slug: string; number: number }
  | { kind: 'flow'; ticket: string };

export type Approval = {
  kind: 'prompt' | 'skill' | 'flow' | 'docs';
  id: string;
  title: string;
  who: string | null;
  at: string;
  note: string;
  /** null when it has to be opened in Radicle: a question to answer, a page to read. */
  decide: DecisionTarget | null;
};

/** `note` travels only with a flow's stage; the other two have no place for it. */
export type Decision = { target: DecisionTarget; approve: boolean; note: string };

/** Orca opens the board's tab from a file of the workspace on screen. */
export type Opened = {
  state: 'opened' | 'asking' | 'nowhere' | 'remote';
  /** Its name, to say where. */
  workspace: string;
};

declare module 'orca' {
  interface PluginRequests {
    /** Who the saved token belongs to. */
    'session.get': { output: Answer<Session> };
    /** Tries an address and a token, and keeps them when Radicle accepts both. */
    'session.connect': { input: { url: string; token: string }; output: Answer<Session> };
    /** Forgets the address and the token. */
    'session.disconnect': { output: Answer<true> };
    'projects.list': { output: Answer<Project[]> };
    'tickets.list': { input: TicketQuery; output: Answer<TicketGroup[]> };
    'ticket.get': { input: { key: string }; output: Answer<TicketDetail> };
    /** Open milestones of one project, or of all of them. */
    'milestones.list': { input: { project: string | null }; output: Answer<Milestone[]> };
    'milestone.waves': { input: { project: string; name: string }; output: Answer<Waves> };
    /** The branches of the repository on screen in Orca. */
    'branches.list': { output: Answer<Repository> };
    'approvals.list': { output: Answer<Approval[]> };
    'approvals.decide': { input: Decision; output: Answer<true> };
    /** Opens the board's tab. Without a file to open it answers `asking`, unless it may create one. */
    'board.open': { input: { create: boolean }; output: Answer<Opened> };
  }
}
