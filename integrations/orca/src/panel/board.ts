import { addMenu, card, emptyBoard, type CardState } from '../board/card';
import { moveView, ordered, type Source, type View } from '../board/model';
import type { Milestone, Opened } from '../protocol';
import { html, type Html, type Piece } from '../ui/html';
import { t } from '../ui/i18n';
import { icon } from '../ui/icons';
import { loading } from '../ui/pieces';
import type { Queries } from '../ui/queries';

/** What can be kept without looking for it: the projects, and the milestone one is in. */
export function addable(milestone: Milestone | undefined): Html {
  const sources: Source[] = [{ kind: 'branches' }, { kind: 'projects' }];
  if (milestone) {
    const of = { project: milestone.project, milestone: milestone.name };
    sources.unshift({ kind: 'waves', ...of }, { kind: 'load', ...of });
  }
  return addMenu(sources);
}

/** Orca opens the wide tab from a file. Before creating one, the panel asks. */
export type Opening = {
  state: Exclude<Opened['state'], 'opened'>;
  workspace: string;
  /** What to show once it opens; null is the whole wall. */
  source: Source | null;
} | null;

export function openingBox(opening: Opening): Piece {
  if (!opening) return null;
  const { state, workspace } = opening;
  return html`<div class="notice" role="alert">
    <b>${t(`board.${state}`, { workspace })}</b>
    <p>${t(`board.${state}Help`)}</p>
    <div class="acts">
      ${state === 'asking' && html`<button class="btn lime sm" id="create" data-a="create">${t('board.create')}</button>`}
      <button class="btn ghost sm" id="dismiss" data-a="dismiss">
        ${t(state === 'asking' ? 'board.cancel' : 'board.close')}
      </button>
    </div>
  </div>`;
}

export function boardSection(views: View[] | undefined, queries: Queries, cards: CardState): Html {
  if (!views) return loading();
  if (!views.length) return emptyBoard();
  return html`<div class="board-head">
      <span class="mut cut grow">${t('board.count', { count: views.length })}</span>
      <button class="btn ghost sm" data-a="wall" data-focus="wall">
        ${icon('expand')}${t('board.open')}
      </button>
      <button
        class="tool"
        data-a="add"
        data-focus="add"
        title="${t('board.add')}"
        aria-label="${t('board.add')}"
        aria-haspopup="menu"
        aria-expanded="false"
      >
        ${icon('plus')}
      </button>
    </div>
    ${ordered(views).map((view) => card(view, queries, cards))}`;
}

/** Which way a dragged card goes: past the middle of its neighbor, it takes its place. */
export function stepAt(
  y: number,
  boxes: { id: string; top: number; height: number }[],
  id: string,
): 1 | -1 | 0 {
  const at = boxes.findIndex((box) => box.id === id);
  const middle = (index: number) => {
    const box = boxes[index];
    return box && box.top + box.height / 2;
  };
  const [above, below] = [middle(at - 1), middle(at + 1)];
  if (above !== undefined && y < above) return -1;
  return below !== undefined && y > below ? 1 : 0;
}

/** Moves the cards of the list by their grip, with the pointer or with the arrows. */
export function reorder(
  list: HTMLElement,
  cards: CardState,
  update: (change: (views: View[]) => View[]) => Promise<void>,
): void {
  let busy = false;
  const move = async (id: string, step: 1 | -1) => {
    busy = true;
    await update((views) => moveView(views, id, step));
    busy = false;
  };
  const gripOf = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>('.grip') : null;

  list.addEventListener('pointerdown', (event) => {
    const grip = gripOf(event.target);
    if (!grip) return;
    cards.moving = grip.dataset.id ?? null;
    // The cards are drawn again while they move; the list stays.
    list.setPointerCapture(event.pointerId);
    grip.closest('.card')?.classList.add('moving');
  });
  list.addEventListener('pointermove', ({ clientY }) => {
    const { moving } = cards;
    if (!moving || busy) return;
    const boxes = [...list.querySelectorAll<HTMLElement>('.card')].map((element) => {
      const { top, height } = element.getBoundingClientRect();
      return { id: element.dataset.id ?? '', top, height };
    });
    const step = stepAt(clientY, boxes, moving);
    if (step) void move(moving, step);
  });
  for (const end of ['pointerup', 'pointercancel']) {
    list.addEventListener(end, () => {
      if (!cards.moving) return;
      cards.moving = null;
      list.querySelector('.card.moving')?.classList.remove('moving');
    });
  }
  list.addEventListener('keydown', (event) => {
    const id = gripOf(event.target)?.dataset.id;
    const step = ({ ArrowUp: -1, ArrowDown: 1 } as const)[event.key];
    if (!id || !step) return;
    event.preventDefault();
    if (!busy) void move(id, step);
  });
}
