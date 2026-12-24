import type { Answer, Branches, BranchGroup, BranchRow, Repository } from '../protocol';
import { html, type Html } from '../ui/html';
import { t } from '../ui/i18n';
import { empty, loading, number, problemBox } from '../ui/pieces';

/** The branches of the repository on screen: a row per ticket, a piece per branch or PR. */

const isMerged = ({ parts }: BranchRow) => parts.every(({ state }) => state === 'merged');
const isReady = ({ state }: BranchRow['parts'][number]) => state !== 'working';
const rowsOf = ({ groups }: Branches) => groups.flatMap(({ rows }) => rows);

export function rowState(row: BranchRow): string {
  if (isMerged(row)) return t('branches.merged');
  const ready = row.parts.filter(isReady).length;
  if (ready === row.parts.length) return t('branches.ready');
  return ready ? t('branches.some', { ready, total: row.parts.length }) : t('branches.working');
}

/** How much of a ticket is written, from 0 to 1. */
export const ready = ({ parts }: BranchRow): number =>
  parts.filter(isReady).length / Math.max(1, parts.length);

/** The branches by ticket, for the views that are not about branches. */
export function rowsByTicket(answer: Answer<Repository> | undefined): Map<string, BranchRow> {
  if (!answer?.ok || answer.data.kind !== 'branches') return new Map();
  return new Map(rowsOf(answer.data).flatMap((row) => (row.key ? [[row.key, row]] : [])));
}

/** The Radicle project that the repository on screen works on: the one of most of its branches. */
export function projectOnScreen(answer: Answer<Repository> | undefined): string | null {
  const count = new Map<string, number>();
  for (const key of rowsByTicket(answer).keys()) {
    const project = key.split('-')[0] ?? '';
    count.set(project, (count.get(project) ?? 0) + 1);
  }
  const [first] = [...count].sort(([, a], [, b]) => b - a);
  return first?.[0] ?? null;
}

export const pieces = (row: BranchRow): Html =>
  html`<span class="parts" role="img" aria-label="${rowState(row)}"
    >${row.parts.map(({ state, name }) => html`<i class="${state}" title="${name}"></i>`)}</span
  >`;

/** The pull requests of a row that is in, or the lines of one that still moves. */
function amount(row: BranchRow): Html {
  const names = row.parts.map(({ name }) => name).filter((name) => name.startsWith('#'));
  const [first] = names;
  const last = names.at(-1);
  if (isMerged(row) && first) {
    return html`<span class="mono"
      >${last === first ? first : t('branches.range', { first, last: last ?? first })}</span
    >`;
  }
  if (!row.added && !row.removed) return html``;
  return html`<span class="mono"
    >${row.added > 0 && html`<span class="plus">+${number(row.added)}</span>`}
    ${row.removed > 0 && html`<span class="minus">−${number(row.removed)}</span>`}</span
  >`;
}

function branch(row: BranchRow): Html {
  const inside = html`<span class="name"
      >${row.key && html`<span class="mono mut">${row.key}</span>`}<span class="cut"
        >${row.title}</span
      ></span
    >${pieces(row)}<span class="foot"><span>${rowState(row)}</span>${amount(row)}</span>`;
  return row.key
    ? html`<button
        class="branch"
        data-a="ticket"
        data-key="${row.key}"
        data-focus="ticket-${row.key}"
        title="${row.title}"
      >
        ${inside}
      </button>`
    : html`<div class="branch" title="${row.branch}">${inside}</div>`;
}

const group = ({ base, rows }: BranchGroup): Html =>
  html`${base && html`<p class="trunk on"><i></i><span class="mono cut">${base}</span></p>`}
    <div class="tree ${base && 'on'}">${rows.map(branch)}</div>`;

const KEY = ['merged', 'ready', 'working'] as const;

/** Every row, under the branch it goes into. */
export function tree(found: Branches): Html {
  return html`<div class="branches">
    <p class="trunk"><i></i><span class="mono">${found.trunk}</span></p>
    ${found.groups.map(group)}
    <p class="key">
      ${KEY.map((state) => html`<span><i class="${state}"></i>${t(`branches.${state}`)}</span>`)}
    </p>
  </div>`;
}

export function branchesTotal(found: Branches): Html {
  const rows = rowsOf(found);
  const done = rows.filter(isMerged).length;
  return html`<b>${t('branches.total', { done, total: rows.length })}</b>`;
}

const SHOWN = 6;

export function branchesSmall(found: Branches): Html {
  const [first] = found.groups;
  const rows = rowsOf(found).slice(0, SHOWN);
  return html`<p class="line">
      <span class="fixed">${branchesTotal(found)}</span
      ><span class="mono cut">${first?.base ?? found.trunk}</span>
    </p>
    ${rows.map((row) => {
      const ready = row.parts.filter(isReady).length;
      return html`<div class="branch-row" title="${row.title}">
        <span class="mono mut cut">${row.key ?? row.branch.split('/').at(-1)}</span
        >${pieces(row)}<span class="mut">${ready}/${row.parts.length}</span>
      </div>`;
    })}`;
}

/** Draws the branches, or says why there are none to draw. */
export function repository(
  answer: Answer<Repository> | undefined,
  draw: (found: Branches) => Html,
): Html {
  if (!answer) return loading();
  if (!answer.ok) return problemBox(answer.problem);
  const { data } = answer;
  if (data.kind !== 'branches') return empty(t(`branches.${data.kind}`), t('branches.noneHelp'));
  return data.groups.length ? draw(data) : empty(t('branches.empty'), t('branches.emptyHelp'));
}
