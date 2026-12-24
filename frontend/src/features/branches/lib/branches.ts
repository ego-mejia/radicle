import type { BranchesBlock } from '../../../components/blocks/types';
import type { BranchPart, ProjectBranches, RepoBranches } from '../../../services/api/branches';

export type BranchesSearch = { who?: 'mine' };

/** Whose branches the tab shows, as its address keeps it. */
export function branchesSearch(search: Record<string, unknown>): BranchesSearch {
  return { who: search.who === 'mine' ? 'mine' : undefined };
}

export type Drawn = { repo: RepoBranches; block: BranchesBlock | null };

const rowsOf = (repo: RepoBranches) => repo.groups.flatMap((g) => g.rows);
const idOf = (part: { branch: string }, pull?: number | null) => `${part.branch}#${pull ?? ''}`;

/** How many rows don't fit in the drawing. */
export const hidden = (repo: RepoBranches) => repo.groups.reduce((sum, g) => sum + g.more, 0);

/** Each repo with its drawing, which only the ones with branches have; or only your rows. */
export function drawn({ repos, blocks }: ProjectBranches, mine: boolean): Drawn[] {
  const drawings = blocks.filter((b): b is BranchesBlock => b.type === 'branches');
  return repos.map((repo) => {
    const block = repo.groups.length ? (drawings.shift() ?? null) : null;
    if (!block || !mine) return { repo, block };
    const yours = new Set(
      rowsOf(repo)
        .filter((r) => r.mine)
        .flatMap((r) => r.parts.map((p) => idOf(p, p.pull?.number))),
    );
    const bases = block.bases
      .map((b) => ({
        ...b,
        waiting: [],
        rows: b.rows.filter((r) => yours.has(idOf(r.parts[0]!, r.parts[0]!.pull))),
      }))
      .filter((b) => b.rows.length);
    return { repo, block: bases.length ? { ...block, bases } : null };
  });
}

/** Everything Radicle knows of the branch that the drawing shows. */
export function partOf(
  repo: RepoBranches,
  drawnPart: { branch: string; pull?: number | null },
): { part: BranchPart; ticket: string | null } | null {
  for (const row of rowsOf(repo)) {
    const part = row.parts.find((p) => idOf(p, p.pull?.number) === idOf(drawnPart, drawnPart.pull));
    if (part) return { part, ticket: row.ticket?.key ?? null };
  }
  return null;
}
