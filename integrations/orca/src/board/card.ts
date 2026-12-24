import { html, type Html, type Piece } from '../ui/html';
import { t } from '../ui/i18n';
import { icon } from '../ui/icons';
import { empty, when } from '../ui/pieces';
import type { Queries } from '../ui/queries';
import { small, viewIcon, viewName } from '../views';
import type { Source, View } from './model';

/** A saved view, the same in the panel's list and on the wall. */

export type CardState = { renaming: string | null; moving: string | null };

const button = (view: View, action: string, label: string, inside: Piece, more: Piece = ''): Html =>
  html`<button
    class="tool"
    data-a="${action}"
    data-id="${view.id}"
    data-focus="${action} ${view.id}"
    title="${label}"
    aria-label="${label}: ${viewName(view)}"
    ${more}
  >
    ${inside}
  </button>`;

export function card(view: View, queries: Queries, state: CardState, wall = false): Html {
  const { id, pinned, source, savedAt } = view;
  const name = viewName(view);
  return html`<article class="card ${state.moving === id && 'moving'}" data-id="${id}">
    <header>
      <button
        class="grip"
        data-id="${id}"
        data-focus="grip ${id}"
        title="${t('board.move')}"
        aria-label="${t(wall ? 'board.moveOnWall' : 'board.moveInList', { name })}"
      >
        ${icon('grip')}
      </button>
      ${
        state.renaming === id
          ? html`<input id="name" value="${name}" maxlength="60" aria-label="${t('board.name')}" />`
          : html`<h3 class="cut" title="${name}">${name}</h3>`
      }
      ${
        wall
          ? button(view, 'show', t('board.large'), icon('expand'))
          : button(view, 'pin', t(pinned ? 'board.unpin' : 'board.pin'), icon('pin'), [
              html`aria-pressed="${String(pinned)}"`,
            ])
      }
      ${button(view, 'options', t('board.options'), icon('more'), html`aria-haspopup="menu" aria-expanded="false"`)}
    </header>
    <div class="preview" data-a="show" data-id="${id}">${small(source, queries)}</div>
    ${savedAt && html`<p class="by">${t('board.savedAt', { when: when(savedAt) })}</p>`}
  </article>`;
}

const item = (action: string, data: Html, name: Html, inside: string, kind = ''): Html =>
  html`<button role="menuitem" class="${kind}" data-a="${action}" ${data}>
    ${name}<span class="cut">${inside}</span>
  </button>`;

/** What can be done with a view. The list also moves it, for whoever does not drag. */
export function optionsMenu(view: View, moves: { up: boolean; down: boolean }): Html {
  const data = html`data-id="${view.id}"`;
  return html`${item('show', data, icon('expand'), t('board.large'))}
    ${item('rename', data, icon('pencil'), t('board.rename'))}
    ${moves.up && item('up', data, icon('up'), t('board.up'))}
    ${moves.down && item('down', data, icon('downArrow'), t('board.down'))}
    <hr />
    ${item('remove', data, icon('trash'), t('board.remove'), 'bad')}`;
}

export const sourceData = (source: Source): Html => html`data-source="${JSON.stringify(source)}"`;

/** Next to what is on screen: keep it on the board, or see it wide. */
export function viewTools(source: Source): Html {
  const tool = (action: string, label: string, inside: Html) =>
    html`<button
      class="tool"
      data-a="${action}"
      data-focus="${action}"
      ${sourceData(source)}
      title="${label}"
      aria-label="${label}"
    >
      ${inside}
    </button>`;
  return html`${tool('keep', t('board.keep'), icon('pin'))}${tool('wide', t('board.large'), icon('expand'))}`;
}

/** The views that can be added from here, each with its own icon. */
export function addMenu(sources: Source[]): Html {
  return html`${item('build', html``, icon('board'), t('board.build'))}
    <hr />
    ${sources.map((source) =>
      item('keep', sourceData(source), viewIcon(source), viewName({ name: null, source })),
    )}`;
}

/** A board with nothing on it offers to build itself. */
export const emptyBoard = (): Html =>
  empty(
    t('board.empty'),
    t('board.emptyHelp'),
    html`<button class="btn lime sm" data-a="build" data-focus="build">
        ${icon('board')}${t('board.build')}
      </button>
      <button
        class="btn sm"
        data-a="add"
        data-focus="add"
        aria-haspopup="menu"
        aria-expanded="false"
      >
        ${icon('plus')}${t('board.add')}
      </button>`,
  );
