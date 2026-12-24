import { basename, dirname } from 'node:path';
import type { OrcaWorkerApi } from 'orca/worker';
import type { Branches, BranchGroup, BranchRow, Part, Repository } from '../protocol';
import type { Connection } from './client';
import { gitIn, lines, linesOf, quiet, type Git } from './git';
import { everything, listProjects } from './tickets';

/** The branches of the repository on screen, read with git and nothing else: it never writes,
 * and it never goes to the network. */

/** Older branches are rarely someone's work of today. */
const RECENT_DAYS = 21;
const MAX_TIPS = 200;
const MAX_GROUPS = 3;
const MAX_ROWS = 14;
/** How many folders are asked whether they have changes without a commit. */
const MAX_FOLDERS = 12;

/** `shared` when origin has it at the same commit. */
type Tip = { name: string; hash: string; folder: string; shared: boolean };
type Commit = { hash: string; parents: string[]; subject: string; text: string };
/** The ticket a text is about: `RAD-12` in a message, `rad-12` in a branch. */
export function ticketIn(text: string, projects: string[]): string | null {
  for (const [, project = '', number] of text.matchAll(/\b([a-z][a-z0-9]{1,9})-(\d+)\b/gi)) {
    const key = `${project.toUpperCase()}-${number}`;
    if (
      projects.length ? projects.includes(project.toUpperCase()) : project === project.toUpperCase()
    )
      return key;
  }
  return null;
}

async function trunkOf(git: Git): Promise<string | null> {
  const head = (await quiet(git('symbolic-ref', '--short', 'refs/remotes/origin/HEAD'))).trim();
  for (const name of [head, 'origin/main', 'origin/master', 'main', 'master']) {
    if (name && (await quiet(git('rev-parse', '--verify', '--quiet', `${name}^{commit}`)))) {
      return name;
    }
  }
  return null;
}

/** The recent branches that are not whole in the trunk, the newest first. One that is both here
 * and in origin counts once, as it is where it moved last. */
async function tipsOf(git: Git, trunk: string, now: number): Promise<Tip[]> {
  const format = '%(objectname)%09%(committerdate:unix)%09%(refname)%09%(worktreepath)';
  const refs = await git(
    ...['for-each-ref', '--sort=-committerdate', `--no-merged=${trunk}`, `--format=${format}`],
    ...['refs/heads', 'refs/remotes/origin'],
  );
  const oldest = now / 1000 - RECENT_DAYS * 86_400;
  const tips = new Map<string, Tip>();
  for (const line of lines(refs)) {
    const [hash = '', date, ref = '', folder = ''] = line.split('\t');
    const name = ref.replace(/^refs\/(heads|remotes\/origin)\//, '');
    if (name === 'HEAD' || Number(date) < oldest) continue;
    const shared = ref.startsWith('refs/remotes/');
    const known = tips.get(name);
    if (!known) tips.set(name, { name, hash, folder, shared });
    else if (known.hash === hash)
      Object.assign(known, { folder: known.folder || folder, shared: true });
  }
  return [...tips.values()].slice(0, MAX_TIPS);
}

async function commitsOf(git: Git, trunk: string, tips: Tip[]): Promise<Map<string, Commit>> {
  const hashes = [...new Set(tips.map(({ hash }) => hash))];
  if (!hashes.length) return new Map();
  const log = await git('log', '--format=%H%x1f%P%x1f%s%x1f%b%x1e', ...hashes, '--not', trunk);
  return new Map(
    log.split('\x1e').flatMap((entry) => {
      const [hash = '', parents = '', subject = '', body = ''] = entry.trimStart().split('\x1f');
      if (!hash) return [];
      return [
        [
          hash,
          {
            hash,
            parents: lines(parents.replaceAll(' ', '\n')),
            subject,
            text: `${subject}\n${body}`,
          },
        ],
      ];
    }),
  );
}

/** A branch from its tip back to the trunk, following what it was on, not what it merged. */
function chainOf(commits: Map<string, Commit>, hash: string): Commit[] {
  const chain: Commit[] = [];
  for (let at = commits.get(hash); at; at = commits.get(at.parents[0] ?? '')) chain.push(at);
  return chain;
}

function reachable(commits: Map<string, Commit>, hash: string): Set<string> {
  const seen = new Set<string>();
  const next = [hash];
  for (let at = next.pop(); at !== undefined; at = next.pop()) {
    if (seen.has(at) || !commits.has(at)) continue;
    seen.add(at);
    next.push(...(commits.get(at)?.parents ?? []));
  }
  return seen;
}

/** `feat: something (#12)` and `feat: something` are the same work, squashed or not. */
const plain = (subject: string) => subject.replace(/ \(#\d+\)$/, '');

/** What the trunk already has under a new commit: git cannot tell that a squashed branch is in. */
async function squashed(git: Git, trunk: string): Promise<Set<string>> {
  const log = await git('log', '--format=%s', `--since=${RECENT_DAYS * 2} days ago`, trunk);
  return new Set(lines(log).map(plain));
}

type Base = { tip: Tip; chain: Commit[]; inside: Set<string> };

/** Branches that others are merged into, like the one of a wave or a release. Of those with the
 * same merges, the shortest is the base and the others are on top of it. */
function basesOf(commits: Map<string, Commit>, tips: Tip[]): Base[] {
  const merges = (chain: Commit[]) => chain.filter(({ parents }) => parents.length > 1);
  const found = new Map<string, { tip: Tip; chain: Commit[] }>();
  for (const tip of tips) {
    const chain = chainOf(commits, tip.hash);
    const [last, ...rest] = merges(chain);
    if (!last || !rest.length) continue;
    const known = found.get(last.hash);
    const longer = known ? chain.length - known.chain.length : -1;
    // At the same commit, the base is the one that is in origin.
    if (longer < 0 || (longer === 0 && tip.shared && !known?.tip.shared)) {
      found.set(last.hash, { tip, chain });
    }
  }
  // A branch that began from an older state of a base repeats part of its merges.
  const all = [...found.values()].sort((a, b) => b.chain.length - a.chain.length);
  const bases = all.filter(
    ({ chain }, i) =>
      !all.slice(0, i).some((other) => other.chain.some((c) => c.hash === merges(chain)[0]?.hash)),
  );
  return bases
    .sort((a, b) => tips.indexOf(a.tip) - tips.indexOf(b.tip))
    .slice(0, MAX_GROUPS)
    .map(({ tip, chain }) => ({ tip, chain, inside: reachable(commits, tip.hash) }));
}

/** The parts of one ticket go in one row, wherever they are. */
function into(rows: Map<string, BranchRow>, piece: Omit<BranchRow, 'parts'>, parts: Part[]): void {
  const id = piece.key ?? piece.branch;
  const row = rows.get(id);
  if (!row) {
    rows.set(id, { ...piece, parts: [...parts] });
    return;
  }
  row.parts.push(...parts);
  row.added += piece.added;
  row.removed += piece.removed;
}

async function merged(
  git: Git,
  trunk: string,
  base: Base,
  projects: string[],
  rows: Map<string, BranchRow>,
): Promise<number> {
  const log = await git(
    ...['log', '--first-parent', '--merges', '-m', '--reverse', '--no-textconv', '--shortstat'],
    ...['--format=%x1e%H%x1f', `${trunk}..${base.tip.hash}`],
  );
  const stats = new Map(
    log.split('\x1e').map((entry) => {
      const [hash = '', stat = ''] = entry.split('\x1f');
      return [hash.trim(), linesOf(stat)];
    }),
  );
  let prs = 0;
  for (const commit of [...base.chain].reverse()) {
    if (commit.parents.length < 2) continue;
    const pr = /#(\d+)/.exec(commit.subject)?.[0];
    if (pr) prs += 1;
    const title = commit.subject.replace(/^Merge\b[^:]*: /, '');
    into(
      rows,
      {
        key: ticketIn(commit.text, projects),
        title,
        branch: pr ?? commit.hash,
        ...(stats.get(commit.hash) ?? { added: 0, removed: 0 }),
      },
      [{ state: 'merged', name: pr ?? title }],
    );
  }
  return prs;
}

/** What each ticket has in its branches: merged, ready to merge, or still being written. */
export async function readBranches(
  git: Git,
  projects: string[],
  now = Date.now(),
): Promise<Branches | null> {
  const trunk = await trunkOf(git);
  if (!trunk) return null;
  const folder = (await git('rev-parse', '--path-format=absolute', '--git-common-dir')).trim();
  const tips = await tipsOf(git, trunk, now);
  const commits = await commitsOf(git, trunk, tips);
  const bases = basesOf(commits, tips);
  const names = new Map<string, string>();
  for (const { name, hash } of tips) if (!names.has(hash)) names.set(hash, name);

  const already = await squashed(git, trunk);
  const open = tips.filter(
    (tip) =>
      !bases.some((base) => base.tip === tip || base.inside.has(tip.hash)) &&
      !already.has(plain(commits.get(tip.hash)?.subject ?? '')),
  );
  // A branch that another one stands on is a part of that one, not a row.
  const chains = new Map(open.map((tip) => [tip, chainOf(commits, tip.hash)]));
  const under = new Set([...chains.values()].flatMap((chain) => chain.slice(1).map((c) => c.hash)));
  const seen = new Set<string>();
  const tops = open.filter(({ hash }) => {
    if (under.has(hash) || seen.has(hash)) return false;
    seen.add(hash);
    return true;
  });

  const writing = new Set<string>();
  const folders = tips.filter((tip) => tip.folder).slice(0, MAX_FOLDERS);
  await Promise.all(
    folders.map(async (tip) => {
      const status = quiet(gitIn(tip.folder)('status', '--porcelain', '--untracked-files=normal'));
      if ((await status).trim()) writing.add(tip.name);
    }),
  );

  const groups: BranchGroup[] = [];
  let prs = 0;
  for (const base of [...bases, null]) {
    const rows = new Map<string, BranchRow>();
    if (base) prs += await merged(git, trunk, base, projects, rows);
    const mine = tops.filter((tip) => {
      const chain = chains.get(tip) ?? [];
      const on = bases.find((b) => chain.some(({ hash }) => b.inside.has(hash)));
      return base ? on === base : !on;
    });
    for (const tip of mine.slice(0, MAX_ROWS)) {
      const chain = chains.get(tip) ?? [];
      const from = chain.findIndex(({ hash }) => base?.inside.has(hash));
      const own = from === -1 ? chain : chain.slice(0, from);
      const parts = own.flatMap(({ hash, subject }): Part[] =>
        names.has(hash) ? [{ state: 'ready', name: names.get(hash) ?? subject }] : [],
      );
      const about = `${tip.name}\n${own.map(({ text }) => text).join('\n')}`;
      const since = own.at(-1)?.parents[0] ?? trunk;
      const stat = linesOf(
        await quiet(git('diff', '--no-ext-diff', '--no-textconv', '--shortstat', since, tip.hash)),
      );
      into(
        rows,
        {
          key: ticketIn(about, projects),
          title: own[0]?.subject ?? tip.name,
          branch: tip.name,
          ...stat,
        },
        [
          ...parts.reverse(),
          ...(writing.has(tip.name) ? [{ state: 'working', name: tip.name } as const] : []),
        ],
      );
    }
    // Work without a commit yet, in a branch that starts at what is already merged.
    for (const tip of base ? folders : []) {
      if (!writing.has(tip.name) || tip === base?.tip || !base?.inside.has(tip.hash)) continue;
      into(
        rows,
        {
          key: ticketIn(tip.name, projects),
          title: tip.name,
          branch: tip.name,
          added: 0,
          removed: 0,
        },
        [{ state: 'working', name: tip.name }],
      );
    }
    // What still moves goes first.
    const drafts = [...rows.values()].reverse();
    const moving = (row: BranchRow) => row.parts.some(({ state }) => state !== 'merged');
    const sorted = [...drafts.filter(moving), ...drafts.filter((row) => !moving(row))];
    if (sorted.length) {
      groups.push({ base: base?.tip.name ?? null, rows: sorted.slice(0, MAX_ROWS) });
    }
  }
  return {
    kind: 'branches',
    repository: basename(dirname(folder)),
    trunk: trunk.replace(/^origin\//, ''),
    prs,
    groups,
  };
}

/** The titles people read in Radicle, instead of those of the commits. */
async function named(connection: Connection, found: Branches): Promise<Branches> {
  const keys = found.groups.flatMap(({ rows }) => rows.flatMap(({ key }) => key ?? []));
  if (!keys.length) return found;
  const q = `key in (${[...new Set(keys)].join(', ')})`;
  const path = `/tickets?${new URLSearchParams({ q, limit: '100' })}`;
  const tickets = await everything<{ key: string; title: string }>(connection, path);
  const titles = new Map(tickets.map(({ key, title }) => [key, title]));
  const groups = found.groups.map(({ base, rows }) => ({
    base,
    rows: rows.map((row) => ({ ...row, title: titles.get(row.key ?? '') ?? row.title })),
  }));
  return { ...found, groups };
}

/** The repository of the workspace on screen, or why there is nothing to show. */
export async function listBranches(
  { host }: Pick<OrcaWorkerApi, 'host'>,
  connection: Connection,
): Promise<Repository> {
  const here = await host.call('workspace.readContext', {});
  const { workspaces } = await host.call('workspace.list', {});
  const workspace = workspaces.find(({ id }) => id === here?.workspaceId);
  if (!workspace) return { kind: 'nowhere' };
  if (workspace.hostId && workspace.hostId !== 'local') return { kind: 'remote' };
  const git = gitIn(workspace.path);
  if (!(await quiet(git('rev-parse', '--git-dir')))) return { kind: 'none' };
  const projects = (await listProjects(connection)).map(({ key }) => key);
  const found = await readBranches(git, projects);
  // A ticket this person may not see keeps the title of its commit.
  return found ? named(connection, found).catch(() => found) : { kind: 'none' };
}
