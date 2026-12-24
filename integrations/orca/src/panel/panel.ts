/** The Radicle tab of Orca's right sidebar. */
import { parseAddress } from '../address';
import { boardActions } from '../board/actions';
import type { CardState } from '../board/card';
import type { Source } from '../board/model';
import { readySources } from '../board/ready';
import { createBoard } from '../board/store';
import type { Problem, TicketFilter } from '../protocol';
import { html, type Html } from '../ui/html';
import { t } from '../ui/i18n';
import { icon } from '../ui/icons';
import { speaker, type Language } from '../ui/language';
import { ask, copy, draw, find, listen, openRadicle, toast, toggleMenu } from '../ui/page';
import { loading, number, problemOf, projectSquare } from '../ui/pieces';
import { createQueries } from '../ui/queries';
import { projectOnScreen } from '../views/branches';
import { approvalsSection } from './approvals';
import { addable, boardSection, openingBox, reorder, type Opening } from './board';
import { branchesSection } from './branches';
import { connectView, DEFAULT_ADDRESS, offlineView, opensInBrowser } from './connect';
import { keep, restore, SECTION_ICONS, SECTIONS, type Section } from './state';
import { ticketView } from './ticket';
import { ticketList, ticketTools } from './tickets';
import { pickMilestone, wavesSection } from './waves';

const STALE_MS = 60_000;
const TYPING_MS = 250;

const state = restore(localStorage);
const queries = createQueries(ask, () => render());
/** Why the connect form is on screen, or null while there is a session. */
let connecting: { problem: Problem | null; url: string } | null = null;
let listScroll = 0;
const board = createBoard(window.orca.storage, { change: () => render() });
const cards: CardState = { renaming: null, moving: null };
let opening: Opening = null;

const head = find('#head')!;
const tools = find('#tools')!;
const body = find('#body')!;

function header(): Html {
  const projects = queries.read('projects.list');
  const all = projects?.ok ? projects.data : [];
  const project = all.find((p) => p.key === state.project);
  const name = project?.name ?? state.project ?? t('header.all');
  const label = t('header.pick', { name });
  const approvals = queries.read('approvals.list');
  const waiting = approvals?.ok ? approvals.data.length : 0;
  return html`<div class="head">
      <button
        class="pick"
        data-a="pick"
        data-focus="pick"
        aria-haspopup="menu"
        aria-expanded="false"
        aria-label="${label}"
      >
        ${state.project ? projectSquare({ key: state.project }) : html`<span class="sq all">${icon('layers', 'xs')}</span>`}
        <span class="cut">${name}</span>${icon('down', 'xs')}
      </button>
      <span class="grow"></span>
      <button
        class="tool"
        data-a="refresh"
        data-focus="refresh"
        title="${t('header.refresh')}"
        aria-label="${t('header.refresh')}"
      >
        ${icon('refresh')}
      </button>
      <button
        class="tool"
        data-a="more"
        data-focus="more"
        aria-haspopup="menu"
        aria-expanded="false"
        title="${t('header.more')}"
        aria-label="${t('header.more')}"
      >
        ${icon('more')}
      </button>
    </div>
    ${
      SECTIONS.length > 1 &&
      html`<div class="sections" role="tablist" aria-label="${t('header.sections')}">
        ${SECTIONS.map(
          (id) =>
            html`<button
              role="tab"
              data-a="section"
              data-id="${id}"
              data-focus="section-${id}"
              aria-selected="${String(state.section === id)}"
              tabindex="${state.section === id ? 0 : -1}"
              aria-label="${t(`section.${id}`)}"
              title="${t(`section.${id}`)}"
            >
              ${icon(SECTION_ICONS[id])}<span class="name">${t(`section.${id}`)}</span
              >${id === 'approvals' && waiting > 0 && html`<span class="badge" aria-label="${t('approvals.waiting', { count: waiting })}">${waiting}</span>`}
            </button>`,
        )}
      </div>`
    }`;
}

function sectionBody(): Html {
  const { section, project, filter, text } = state;
  if (section === 'board') {
    // Asked for ahead of time: the menu to add views offers the milestone in progress.
    queries.read('milestones.list', { project });
    queries.read('branches.list');
    return boardSection(board.views(), queries, cards);
  }
  if (section === 'waves') {
    return wavesSection(
      state,
      queries.read('milestones.list', { project }),
      (m) => queries.read('milestone.waves', { project: m.project, name: m.name }),
      queries.read('branches.list'),
    );
  }
  if (section === 'branches') return branchesSection(queries.read('branches.list'));
  if (section === 'approvals') return approvalsSection(state, queries.read('approvals.list'));
  return ticketList(state, queries.read('tickets.list', { project, filter, text: text.trim() }));
}

function render(): void {
  const session = connecting ? null : queries.read('session.get');
  if (session?.ok) state.session = session.data;
  const problem = session && !session.ok ? session.problem : null;
  if (problem?.kind === 'disconnected' || problem?.kind === 'token') {
    connecting = { problem, url: problem.kind === 'token' ? problem.url : DEFAULT_ADDRESS };
  }
  if (connecting || problem || !session) {
    draw(head, html``);
    draw(tools, html``);
    draw(body, connecting ? connectView(connecting) : problem ? offlineView(problem) : loading());
    return;
  }
  draw(head, header());
  const filters = !state.ticket && state.section === 'tickets' && ticketTools(state);
  draw(tools, html`${openingBox(opening)}${filters}`);
  draw(
    body,
    state.ticket
      ? ticketView(state.ticket, queries.read('ticket.get', { key: state.ticket }))
      : sectionBody(),
  );
}

function show(changes: Partial<typeof state>): void {
  Object.assign(state, changes);
  keep(localStorage, state);
  render();
}

function goTo(section: Section): void {
  show({ section, ticket: null, deciding: null });
  body.scrollTop = 0;
}

/** Shows a view, or the whole wall, in the tab of the center. */
async function openWide(source: Source | null, create = false): Promise<void> {
  await board.request(source);
  const answer = await ask('board.open', { create });
  if (!answer.ok) toast(problemOf(answer.problem).help);
  const { state: opened, workspace } = answer.ok
    ? answer.data
    : { state: 'opened' as const, workspace: '' };
  opening = opened === 'opened' ? null : { state: opened, workspace, source };
  render();
  find(opened === 'asking' ? '#create' : '#dismiss')?.focus();
}

async function submit(form: HTMLFormElement): Promise<void> {
  const data = new FormData(form);
  const url = String(data.get('url') ?? '');
  const button = find<HTMLButtonElement>('[type=submit]', form);
  if (button) {
    button.disabled = true;
    button.textContent = t('connect.busy');
  }
  const answer = await ask('session.connect', { url, token: String(data.get('token') ?? '') });
  if (answer.ok) {
    connecting = null;
    queries.clear();
    return;
  }
  connecting = { problem: answer.problem, url };
  delete body.dataset.drawn;
  render();
  find(answer.problem.kind === 'token' ? '#token' : '#url')?.focus();
}

const language = speaker(window.orca.storage, window.orca.locale, () => render());
reorder(body, cards, board.update);

listen({
  ...boardActions({
    board,
    cards,
    render,
    open: (source) => void openWide(source),
    list: true,
    ready: () => readySources(state.project, state.milestone),
  }),
  wall: () => openWide(null),
  create: () => openWide(opening?.source ?? null, true),
  dismiss() {
    opening = null;
    render();
  },
  add(_, button) {
    const all = queries.read('milestones.list', { project: state.project });
    const here = projectOnScreen(queries.read('branches.list'));
    toggleMenu(
      button,
      addable(all?.ok ? pickMilestone(all.data, state.milestone, here) : undefined),
    );
  },
  refresh: () => queries.refresh(),
  section: ({ id }) => goTo(id as Section),
  pick(_, button) {
    const projects = queries.read('projects.list');
    if (!projects) return;
    if (!projects.ok) {
      toast(problemOf(projects.problem).title);
      return;
    }
    const total = projects.data.reduce((sum, p) => sum + p.open, 0);
    const item = (key: string, name: string, open: number, square: Html) =>
      html`<button role="menuitem" data-a="project" data-key="${key}">
        ${square}<span class="cut">${name}</span><span class="count">${number(open)}</span>
      </button>`;
    toggleMenu(
      button,
      html`${item('', t('header.all'), total, html`<span class="sq all">${icon('layers', 'xs')}</span>`)}
        <hr />
        ${projects.data.map((p) => item(p.key, p.name, p.open, projectSquare(p)))}`,
    );
  },
  project: ({ key }) => show({ project: key || null, ticket: null }),
  more: (_, button) =>
    toggleMenu(
      button,
      html`<button role="menuitem" data-a="open" data-path="/">
          ${icon('external')}${t('header.open')}
        </button>
        <button role="menuitem" data-a="language" data-tag="${t('header.otherLanguage')}">
          ${icon('language')}${t('header.speakOther')}
        </button>
        <hr />
        <button role="menuitem" data-a="disconnect">
          ${icon('unplug')}${t('header.disconnect')}
        </button>`,
    ),
  language: ({ tag }) => language.choose(tag as Language),
  async disconnect() {
    const { url } = state.session ?? { url: DEFAULT_ADDRESS };
    await ask('session.disconnect');
    state.session = null;
    connecting = { problem: null, url };
    queries.clear();
  },
  change() {
    const session = queries.read('session.get');
    const problem = session && !session.ok ? session.problem : null;
    connecting = {
      problem: null,
      url: problem?.kind === 'offline' ? problem.url : DEFAULT_ADDRESS,
    };
    render();
    find('#url')?.focus();
  },
  profile() {
    const url = parseAddress(find<HTMLInputElement>('#url')?.value ?? '');
    if (url) openRadicle(url, '/me');
    else toast(t('problem.address'));
  },
  open: ({ path }) => state.session && openRadicle(state.session.url, path),
  all: () =>
    state.session &&
    openRadicle(state.session.url, state.project ? `/p/${state.project}` : '/tickets'),
  group({ name = '' }, button) {
    show({ closed: { ...state.closed, [name]: button.getAttribute('aria-expanded') === 'true' } });
  },
  clear() {
    show({ filter: 'all', text: '' });
    find('#q')?.focus();
  },
  ticket({ key }) {
    if (!state.ticket) listScroll = body.scrollTop;
    show({ ticket: key ?? null });
    body.scrollTop = 0;
    find('#back')?.focus({ preventScroll: true });
  },
  back() {
    const key = state.ticket;
    show({ ticket: null });
    body.scrollTop = listScroll;
    find(`[data-focus="ticket-${CSS.escape(key ?? '')}"]`)?.focus({ preventScroll: true });
  },
  wave({ name = '' }, button) {
    show({ closed: { ...state.closed, [name]: button.getAttribute('aria-expanded') === 'true' } });
  },
  decide({ id = '', approve }) {
    show({ deciding: { id, approve: approve === '1' } });
    find(find('#note') ? '#note' : '#confirm')?.focus();
  },
  cancel: () => show({ deciding: null }),
  async confirm({ id }, button) {
    const approvals = queries.read('approvals.list');
    const target = approvals?.ok ? approvals.data.find((a) => a.id === id)?.decide : null;
    if (!target || !state.deciding) return;
    const { approve } = state.deciding;
    const note = find<HTMLTextAreaElement>('#note')?.value.trim() ?? '';
    (button as HTMLButtonElement).disabled = true;
    const answer = await ask('approvals.decide', { target, approve, note });
    if (answer.ok) toast(t(approve ? 'approvals.approved' : 'approvals.rejected'));
    else toast(problemOf(answer.problem).help);
    show({ deciding: null });
    queries.refresh();
  },
  work: ({ key = '' }) => copy(t('ticket.prompt', { key })),
});

let typing: ReturnType<typeof setTimeout> | undefined;
document.addEventListener('input', ({ target }) => {
  if (!(target instanceof HTMLInputElement)) return;
  if (target.id === 'url') {
    const button = find('[data-a=profile]');
    if (button) button.hidden = !opensInBrowser(target.value);
  }
  if (target.id !== 'q') return;
  clearTimeout(typing);
  typing = setTimeout(() => show({ text: target.value }), TYPING_MS);
});
document.addEventListener('change', ({ target }) => {
  if (!(target instanceof HTMLSelectElement)) return;
  if (target.id === 'filter') show({ filter: target.value as TicketFilter });
  if (target.id === 'milestone') show({ milestone: target.value });
});
document.addEventListener('submit', (event) => {
  event.preventDefault();
  void submit(event.target as HTMLFormElement);
});
document.addEventListener('keydown', (event) => {
  const tab = event.target instanceof Element && event.target.closest('[role=tab]');
  const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  if (!tab || !step) return;
  event.preventDefault();
  const next =
    SECTIONS[(SECTIONS.indexOf(state.section) + step + SECTIONS.length) % SECTIONS.length];
  if (next) goTo(next);
  find(`[data-focus="section-${next}"]`)?.focus();
});
window.addEventListener('focus', () => queries.refresh());
setInterval(() => queries.refresh(), STALE_MS);
