import type { CardState } from './card';
import { CARD, changeView, layout, type View } from './model';
import type { Board } from './store';

/** Where each card is on the wall. Until someone moves one, they place themselves and follow the
 * width of the tab; from then on they stay where they were left. */

const STEP = 22;
const EDGE = 8;

export type Wall = {
  /** Puts every card in its place. Call it after drawing them. */
  place: () => void;
  /** Places them all again, in columns. */
  tidy: () => Promise<void>;
};

export function createWall(
  wall: HTMLElement,
  box: HTMLElement,
  board: Board,
  cards: CardState,
): Wall {
  let front: string | null = null;
  const elements = () => [...box.querySelectorAll<HTMLElement>('.card')];
  const elementOf = (id: string) => elements().find((element) => element.dataset.id === id);
  const heightOf = (view: View) => elementOf(view.id)?.offsetHeight ?? 0;
  const placed = (views: View[], all = false) => layout(views, wall.clientWidth, heightOf, all);

  function move(element: HTMLElement, { x, y }: { x: number; y: number }): void {
    element.style.left = `${x}px`;
    element.style.top = `${y}px`;
  }
  function place(): void {
    let [right, bottom] = [0, 0];
    for (const { id, at } of placed(board.views() ?? [])) {
      const element = elementOf(id);
      if (!element || !at) continue;
      move(element, at);
      element.style.zIndex = id === front ? '2' : '';
      right = Math.max(right, at.x + CARD.width + CARD.edge);
      bottom = Math.max(bottom, at.y + element.offsetHeight + CARD.edge);
    }
    box.style.width = `${right}px`;
    box.style.height = `${bottom}px`;
  }
  /** Leaves one card at `at`, and the others where they are seen now. */
  const leave = (id: string, at: { x: number; y: number }) =>
    board.update((views) => changeView(placed(views), id, { at }));
  const placeOf = (id: string) => placed(board.views() ?? []).find((view) => view.id === id)?.at;
  const inside = (x: number, y: number) => ({
    x: Math.max(EDGE, Math.round(x)),
    y: Math.max(EDGE, Math.round(y)),
  });

  let from: { x: number; y: number; at: { x: number; y: number } } | null = null;
  const target = ({ clientX, clientY }: PointerEvent) =>
    from && inside(from.at.x + clientX - from.x, from.at.y + clientY - from.y);

  box.addEventListener('pointerdown', (event) => {
    const pressed = event.target instanceof Element ? event.target : null;
    const element = pressed?.closest<HTMLElement>('.card');
    const holds = pressed?.closest('.grip') ?? !pressed?.closest('button, input');
    if (event.button || !element || !pressed?.closest('header') || !holds) return;
    const id = element.dataset.id ?? '';
    const at = placeOf(id);
    if (!at) return;
    cards.moving = front = id;
    from = { x: event.clientX, y: event.clientY, at };
    element.classList.add('moving');
    box.setPointerCapture(event.pointerId);
  });
  box.addEventListener('pointermove', (event) => {
    const [element, at] = [elementOf(cards.moving ?? ''), target(event)];
    if (element && at) move(element, at);
  });
  const drop = (event: PointerEvent, save: boolean) => {
    const [id, at] = [cards.moving, target(event)];
    if (!id || !at) return;
    const moved = event.clientX !== from?.x || event.clientY !== from.y;
    cards.moving = from = null;
    elementOf(id)?.classList.remove('moving');
    if (save && moved) void leave(id, at).then(place);
    else place();
  };
  box.addEventListener('pointerup', (event) => drop(event, true));
  box.addEventListener('pointercancel', (event) => drop(event, false));
  box.addEventListener('keydown', (event) => {
    const grip = event.target instanceof Element ? event.target.closest('.grip') : null;
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-STEP, 0],
      ArrowRight: [STEP, 0],
      ArrowUp: [0, -STEP],
      ArrowDown: [0, STEP],
    };
    const by = arrows[event.key];
    const id = grip instanceof HTMLElement ? (grip.dataset.id ?? '') : '';
    const at = placeOf(id);
    if (!by || !at) return;
    event.preventDefault();
    front = id;
    void leave(id, inside(at.x + by[0], at.y + by[1])).then(place);
  });
  new ResizeObserver(() => !cards.moving && place()).observe(wall);

  return {
    place,
    tidy: () => board.update((views) => placed(views, true)),
  };
}
