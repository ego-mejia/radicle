import { t } from '../ui/i18n';
import { find, toast, toggleMenu, type Actions } from '../ui/page';
import { optionsMenu, type CardState } from './card';
import {
  addView,
  changeView,
  moveView,
  ordered,
  readSource,
  removeView,
  type Source,
} from './model';
import { fill } from './ready';
import type { Board } from './store';

type Page = {
  board: Board;
  /** What the page keeps about the cards while someone works on them. */
  cards: CardState;
  render: () => void;
  open: (source: Source) => void;
  /** Whether the views are in a list, where they go up and down. */
  list: boolean;
  /** Everything worth keeping of the work in progress. */
  ready: () => Promise<Source[]>;
};

/** Keeping, renaming, pinning and removing views, the same in the panel and on the wall. */
export function boardActions({ board, cards, render, open, list, ready }: Page): Actions {
  const viewOf = (id = '') => board.views()?.find((view) => view.id === id);
  const focus = (id = '') =>
    find(`[data-focus="${CSS.escape(`options ${id}`)}"]`)?.focus({ preventScroll: true });

  function endRename(save: boolean): void {
    const { renaming: id } = cards;
    if (!id) return;
    const name = find<HTMLInputElement>('#name')?.value.trim() || null;
    cards.renaming = null;
    if (save) void board.update((views) => changeView(views, id, { name }));
    else render();
  }
  document.addEventListener('keydown', (event) => {
    if ((event.target as Element).id !== 'name' || event.isComposing) return;
    if (event.key !== 'Enter' && event.key !== 'Escape') return;
    event.preventDefault();
    const id = cards.renaming ?? '';
    endRename(event.key === 'Enter');
    focus(id);
  });
  document.addEventListener('focusout', ({ target }) => {
    if ((target as Element).id !== 'name') return;
    // Drawing the page again also takes the focus away, and gives it back.
    setTimeout(() => document.activeElement?.id !== 'name' && endRename(true));
  });

  const sourceOf = (written = '') => readSource(JSON.parse(written));

  return {
    async keep({ source: written = '' }) {
      const source = sourceOf(written);
      if (!source) return;
      const before = board.views()?.length;
      await board.update((views) => addView(views, source));
      toast(t(board.views()?.length === before ? 'board.already' : 'board.kept'));
    },
    async build() {
      const before = board.views() ?? [];
      const sources = await ready();
      await board.update((views) => fill(views, sources));
      const added = (board.views()?.length ?? 0) - before.length;
      if (!added) toast(t('board.whole'));
      else {
        toast(t('board.built', { count: added }), {
          name: t('board.undo'),
          run: () => board.update(() => before),
        });
      }
    },
    wide({ source: written }) {
      const source = sourceOf(written);
      if (source) open(source);
    },
    show({ id }) {
      const view = viewOf(id);
      if (view) open(view.source);
    },
    options({ id }, button) {
      const views = ordered(board.views() ?? []);
      const at = views.findIndex((view) => view.id === id);
      const view = views[at];
      const can = (step: 1 | -1) => list && views[at + step]?.pinned === view?.pinned;
      if (view) toggleMenu(button, optionsMenu(view, { up: can(-1), down: can(1) }));
    },
    pin: ({ id = '' }) =>
      board.update((views) => changeView(views, id, { pinned: !viewOf(id)?.pinned })),
    rename({ id = '' }) {
      cards.renaming = id;
      render();
      find<HTMLInputElement>('#name')?.select();
    },
    up: ({ id = '' }) => board.update((views) => moveView(views, id, -1)).then(() => focus(id)),
    down: ({ id = '' }) => board.update((views) => moveView(views, id, 1)).then(() => focus(id)),
    async remove({ id = '' }) {
      const at = board.views()?.findIndex((view) => view.id === id) ?? -1;
      const view = board.views()?.[at];
      if (!view) return;
      await board.update((views) => removeView(views, id));
      toast(t('board.removed'), {
        name: t('board.undo'),
        run: () =>
          board.update((views) => {
            const others = removeView(views, id);
            return [...others.slice(0, at), view, ...others.slice(at)];
          }),
      });
    },
  };
}
