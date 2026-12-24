/** The board in the center of Orca: every saved view on a wall, and any of them wide. */
import { empty, loading, problemBox } from '../ui/pieces';
import type { Milestone } from '../protocol';
import { html, type Html } from '../ui/html';
import { t } from '../ui/i18n';
import { icon } from '../ui/icons';
import { speaker } from '../ui/language';
import { ask, copy, draw, find, listen, openRadicle, toast, toggleMenu } from '../ui/page';
import { createQueries } from '../ui/queries';
import { large, viewIcon, viewName } from '../views';
import { boardActions } from './actions';
import { addMenu, card, emptyBoard, sourceData, type CardState } from './card';
import { sameSource, sourceId, type Source } from './model';
import { readySources } from './ready';
import { createBoard } from './store';
import { createWall } from './wall';

const STALE_MS = 60_000;

const queries = createQueries(ask, () => render());
const cards: CardState = { renaming: null, moving: null };
/** What was opened one from the other; empty is the wall. */
let trail: Source[] = [];
let asTable = false;

const bar = find('#bar')!;
const wallBox = find('#wall')!;
const cardsBox = find('#cards')!;
const viewBox = find('#view')!;
const largeBox = find('#large')!;

const board = createBoard(window.orca.storage, {
  change: () => render(),
  request: () => void answerRequest(),
});
const wall = createWall(wallBox, cardsBox, board, cards);

/** Shows what the panel asked for, if it asked for something just now. */
async function answerRequest(): Promise<void> {
  const source = await board.requested();
  if (source !== undefined) go(source ? [source] : []);
}

function go(to: Source[]): void {
  trail = to;
  asTable = false;
  render();
  viewBox.scrollTop = 0;
  find(to.length ? '#back' : '[data-focus="add"]')?.focus({ preventScroll: true });
}

/** The other way to look at the same thing. */
function related(source: Source): Html | null {
  const other: Source | null =
    source.kind === 'waves'
      ? { ...source, kind: 'load' }
      : source.kind === 'load'
        ? { ...source, kind: 'waves' }
        : source.kind === 'map'
          ? { ...source, kind: 'ticket' }
          : null;
  if (!other) return null;
  const name = viewName({ name: null, source: other });
  return html`<button class="btn sm" data-a="instead" ${sourceData(other)}>
    ${viewIcon(other)}${name}
  </button>`;
}

function wideBar(source: Source): Html {
  const saved = board.views()?.find((view) => sameSource(view.source, source));
  return html`<div class="top">
    <button class="back" id="back" data-a="back">
      ${icon('back')}${t(trail.length > 1 ? 'ticket.back' : 'section.board')}
    </button>
    <h1 class="cut">${viewName(saved ?? { name: null, source })}</h1>
    ${related(source)}
    ${!saved && html`<button class="btn sm" data-a="keep" data-focus="keep" ${sourceData(source)}>${icon('pin')}${t('board.keep')}</button>`}
  </div>`;
}

const wallBar = (some: boolean): Html =>
  html`<div class="top">
    <span class="mut grow">${some && t('board.drag')}</span>
    <button class="btn sm" data-a="add" data-focus="add" aria-haspopup="menu" aria-expanded="false">
      ${icon('plus')}${t('board.add')}
    </button>
    ${some && html`<button class="btn sm" data-a="tidy" data-focus="tidy">${icon('grid')}${t('board.tidy')}</button>`}
  </div>`;

function render(): void {
  // A card in the hand is not drawn again until it is dropped.
  if (cards.moving) return;
  const session = queries.read('session.get');
  if (session?.ok) queries.read('milestones.list', { project: null }); // For the menu to add.
  const views = board.views();
  const source = session?.ok ? trail.at(-1) : undefined;
  const ready = session?.ok && views && views.length > 0;
  wallBox.hidden = !ready || !!source;
  viewBox.hidden = !wallBox.hidden;
  draw(bar, !session?.ok ? html`` : source ? wideBar(source) : wallBar(!!views?.length));
  if (!wallBox.hidden) {
    draw(cardsBox, html`${views?.map((view) => card(view, queries, cards, true))}`);
    wall.place();
    return;
  }
  draw(
    largeBox,
    !session || !views
      ? loading()
      : !session.ok
        ? session.problem.kind === 'disconnected' || session.problem.kind === 'token'
          ? empty(t('connect.title'), t('board.connect'))
          : problemBox(session.problem)
        : source
          ? html`<div data-view="${sourceId(source)}">${large(source, queries, asTable)}</div>`
          : emptyBoard(),
  );
}

/** Everything that can be kept without going to look for it: the busiest milestone goes first. */
function choices(milestones: Milestone[]): Source[] {
  const busiest = [...milestones].sort((a, b) => b.active - a.active);
  const of = busiest.flatMap(({ project, name: milestone }): Source[] => [
    { kind: 'waves', project, milestone },
    { kind: 'load', project, milestone },
  ]);
  return [{ kind: 'projects' }, { kind: 'branches' }, ...of];
}

const open = (path: string) => {
  const session = queries.read('session.get');
  if (session?.ok) openRadicle(session.data.url, path);
};

listen({
  ...boardActions({
    board,
    cards,
    render,
    open: (s) => go([...trail, s]),
    list: false,
    ready: () => readySources(null, null),
  }),
  back: () => go(trail.slice(0, -1)),
  instead: ({ source = '' }) => go([...trail.slice(0, -1), JSON.parse(source) as Source]),
  ticket: ({ key = '' }) => go([...trail, { kind: 'ticket', ticket: key }]),
  add(_, button) {
    const all = queries.read('milestones.list', { project: null });
    toggleMenu(button, addMenu(choices(all?.ok ? all.data : [])));
  },
  async tidy() {
    const before = board.views() ?? [];
    await wall.tidy();
    toast(t('board.tidied'), { name: t('board.undo'), run: () => board.update(() => before) });
  },
  table() {
    asTable = !asTable;
    render();
  },
  open: ({ path = '/' }) => open(path),
  work: ({ key = '' }) => copy(t('ticket.prompt', { key })),
  refresh: () => queries.refresh(),
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || event.defaultPrevented || !trail.length) return;
  go(trail.slice(0, -1));
});
window.addEventListener('focus', () => queries.refresh());
setInterval(() => !document.hidden && queries.refresh(), STALE_MS);

// Orca waits for its editors to ask for the file. This one only says which tab it is.
void window.orca.document?.get().catch(() => undefined);
void answerRequest();
speaker(window.orca.storage, window.orca.locale, () => render());
