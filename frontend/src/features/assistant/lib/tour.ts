import type { components } from '../../../services/api/schema';

export type TourStep = components['schemas']['TourStepOut'];

/** The tour cursor is always white, like a real pointer, in light and dark mode. */
export const CURSOR_FILL = '#FFFFFF';

/** The element a step points at: the first visible one with that data-tour id. On a phone the
 * closed sidebar is off to the left, so what is in it doesn't count. */
export function findTarget(target: string): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(`[data-tour="${CSS.escape(target)}"]`);
  return (
    [...all].find((el) => el.getClientRects().length > 0 && el.getBoundingClientRect().right > 0) ??
    null
  );
}

/** Close what the tour left open over a part, as the dialog of an earlier step. The ones where
 * the person wrote something stay. */
export function closeOver(el: HTMLElement, written: ReadonlySet<EventTarget>): void {
  const dialogs = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].reverse();
  for (const dialog of dialogs) {
    if (dialog.contains(el)) return;
    if ([...written].some((field) => dialog.contains(field as Node))) continue;
    dialog.querySelector<HTMLElement>('[data-close-modal]')?.click();
  }
}

export type Box = { top: number; left: number; width: number; height: number };

const CARD = { width: 320, height: 180, gap: 14, edge: 12 };

/** Where the step's card goes: under the part it explains, over it, or inside when the part is
 * as tall as the screen. */
export function cardPlace(box: Box, screen: { width: number; height: number }) {
  const left = Math.max(CARD.edge, Math.min(box.left, screen.width - CARD.width - CARD.edge));
  const under = box.top + box.height + CARD.gap;
  if (under + CARD.height < screen.height) return { top: under, left };
  if (box.top > CARD.height + CARD.gap)
    return { top: box.top - CARD.gap, left, transform: 'translateY(-100%)' };
  return { bottom: 110, left: Math.max(CARD.edge, screen.width - CARD.width - 24) };
}

/** Wait until a target shows up (after a navigation or a dialog opening). */
export async function waitForTarget(target: string, timeoutMs = 4000): Promise<HTMLElement | null> {
  const started = Date.now();
  for (;;) {
    const el = findTarget(target);
    if (el) return el;
    if (Date.now() - started > timeoutMs) return null;
    await new Promise((r) => setTimeout(r, 100));
  }
}

/** The page of a step with {project} filled in, or null if it needs no navigation. */
export function pageFor(step: TourStep, project: string | null): string | null {
  if (!step.page) return null;
  if (step.page.includes('{project}'))
    return project ? step.page.replace('{project}', project) : null;
  return step.page;
}

/** The project in the current URL (/p/PA/...). */
export function projectInPath(pathname: string): string | null {
  return /^\/p\/([^/]+)/.exec(pathname)?.[1]?.toUpperCase() ?? null;
}

/** Tell Radi where to look (he follows the tour cursor). */
export function radiLook(x: number, y: number): void {
  window.dispatchEvent(new CustomEvent('radi:look', { detail: { x, y } }));
}

/** Ask Radi to play a little action, like a wink when a tour ends. */
export function radiPlay(action: 'wink' | 'wave' | 'nudge'): void {
  window.dispatchEvent(new CustomEvent('radi:play', { detail: { action } }));
}
