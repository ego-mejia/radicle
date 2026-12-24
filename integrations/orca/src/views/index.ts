import type { Source, View } from '../board/model';
import { ticketBody } from './ticket';
import type { Answer, Project, TicketDetail } from '../protocol';
import { html, type Html } from '../ui/html';
import { t } from '../ui/i18n';
import type { IconName } from '../ui/icons';
import { icon } from '../ui/icons';
import { loading, number, problemBox, projectSquare, statusIcon } from '../ui/pieces';
import type { Queries } from '../ui/queries';
import { branchesSmall, repository, rowsByTicket, tree } from './branches';
import { loadLarge, loadSmall } from './load';
import { ticketMap } from './map';
import { blocks, columns, summary } from './waves';

/** Every view of the board, small in its card and wide in the tab of the center. */

const ICONS: Record<Source['kind'], IconName> = {
  projects: 'layers',
  branches: 'branch',
  waves: 'waves',
  load: 'bars',
  ticket: 'ticket',
  map: 'map',
};

export function sourceName(source: Source): string {
  if (source.kind === 'projects' || source.kind === 'branches') return t(`view.${source.kind}`);
  if ('ticket' in source) return t(`view.${source.kind}`, { key: source.ticket });
  return t(`view.${source.kind}`, { milestone: source.milestone });
}

export const viewName = ({ name, source }: Pick<View, 'name' | 'source'>): string =>
  name ?? sourceName(source);

export const viewIcon = (source: Source): Html => icon(ICONS[source.kind]);

function answered<T>(answer: Answer<T> | undefined, draw: (data: T) => Html): Html {
  if (!answer) return loading();
  return answer.ok ? draw(answer.data) : problemBox(answer.problem);
}

function projectBars(projects: Project[], large: boolean): Html {
  const most = Math.max(1, ...projects.map((p) => p.open));
  const shown = large ? projects : projects.slice(0, 6);
  return html`${shown.map(({ key, name, open }) => {
    const row = html`${large && projectSquare({ key })}<span class="cut">${name}</span
      ><span class="measure"><b style="width:${(open / most) * 100}%"></b></span
      ><span class="mut">${large ? t('view.open', { count: open }) : number(open)}</span>`;
    return large
      ? html`<button class="project-line" data-a="open" data-path="/p/${key}">${row}</button>`
      : html`<div class="project-row">${row}</div>`;
  })}`;
}

function ticketCard(ticket: TicketDetail): Html {
  const { status, checklist } = ticket;
  const done = checklist.filter((step) => step.checked).length;
  return html`<p class="line">
      <span class="state">${statusIcon(status.category)}<b>${status.name}</b></span>
      <span
        >${checklist.length ? t('ticket.steps', { done, total: checklist.length }) : ticket.area}</span
      >
    </p>
    <p class="clamp">${ticket.title}</p>`;
}

export function small(source: Source, { read }: Queries): Html {
  switch (source.kind) {
    case 'projects':
      return answered(read('projects.list'), (projects) => projectBars(projects, false));
    case 'branches':
      return repository(read('branches.list'), branchesSmall);
    case 'ticket':
      return answered(read('ticket.get', { key: source.ticket }), ticketCard);
    case 'map':
      return answered(read('ticket.get', { key: source.ticket }), (d) => ticketMap(d, false));
    default: {
      const waves = read('milestone.waves', { project: source.project, name: source.milestone });
      if (source.kind === 'load') return answered(waves, loadSmall);
      const rows = rowsByTicket(read('branches.list'));
      return answered(waves, (data) => blocks(data, rows));
    }
  }
}

export function large(source: Source, { read }: Queries, asTable: boolean): Html {
  switch (source.kind) {
    case 'projects':
      return answered(read('projects.list'), (projects) => projectBars(projects, true));
    case 'branches':
      return repository(read('branches.list'), tree);
    case 'ticket':
      return answered(
        read('ticket.get', { key: source.ticket }),
        (d) => html`<div class="detail">${ticketBody(d)}</div>`,
      );
    case 'map':
      return answered(read('ticket.get', { key: source.ticket }), (d) => ticketMap(d, true));
    default: {
      const waves = read('milestone.waves', { project: source.project, name: source.milestone });
      if (source.kind === 'load') return answered(waves, (data) => loadLarge(data, asTable));
      const rows = rowsByTicket(read('branches.list'));
      return answered(waves, (data) => html`${summary(data)}${columns(data, rows)}`);
    }
  }
}
