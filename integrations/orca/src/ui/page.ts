import type { OrcaFrameApi } from 'orca/frame';
import type { PluginRequestInput, PluginRequestOutput, PluginRequests } from 'orca';
import type { Answer } from '../protocol';
import { html, type Html } from './html';
import { t } from './i18n';

/** What every page of the plugin does the same way. */

declare global {
  interface Window {
    readonly orca: OrcaFrameApi;
  }
}

/** Asks the worker. A worker that fails is one more problem to explain, never a silent page. */
export async function ask<K extends keyof PluginRequests>(
  name: K,
  input?: PluginRequestInput<K>,
): Promise<PluginRequestOutput<K>> {
  const request = window.orca.plugin.request as (name: K, input: unknown) => Promise<unknown>;
  try {
    return (await request(name, input)) as PluginRequestOutput<K>;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    const failed: Answer<never> = { ok: false, problem: { kind: 'refused', detail } };
    return failed as PluginRequestOutput<K>;
  }
}

export function find<T extends Element = HTMLElement>(
  selector: string,
  root: ParentNode = document,
) {
  return root.querySelector<T>(selector);
}

/** Puts new markup in place of the old one, keeping where the person was: the focused control
 * (by its `id` or `data-focus`), what is selected in it, and the scroll. */
export function draw(box: HTMLElement, markup: Html): void {
  if (box.dataset.drawn === markup.text) return;
  const active = document.activeElement;
  const inside = active instanceof HTMLElement && box.contains(active) ? active : null;
  const mark = inside?.id ? `#${inside.id}` : inside?.dataset.focus;
  const typing = inside instanceof HTMLInputElement || inside instanceof HTMLTextAreaElement;
  const kept = typing
    ? { value: inside.value, from: inside.selectionStart, to: inside.selectionEnd }
    : null;
  const { scrollTop } = box;
  box.innerHTML = markup.text;
  box.dataset.drawn = markup.text;
  box.scrollTop = scrollTop;
  if (!mark) return;
  const again = find(mark.startsWith('#') ? mark : `[data-focus="${CSS.escape(mark)}"]`, box);
  again?.focus({ preventScroll: true });
  const field = again instanceof HTMLInputElement || again instanceof HTMLTextAreaElement;
  if (kept && field) {
    again.value = kept.value;
    again.setSelectionRange(kept.from, kept.to);
  }
}

export type Actions = Record<string, (data: DOMStringMap, element: HTMLElement) => unknown>;

/** Runs `actions[name]` when something with `data-a="name"` is pressed. */
export function listen(actions: Actions): void {
  // A press in the rest of Orca only shows here as losing the focus.
  window.addEventListener('blur', () => closeMenu(null));
  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const element = target?.closest<HTMLElement>('[data-a]');
    closeMenu(element);
    if (element) void actions[element.dataset.a ?? '']?.(element.dataset, element);
  });
  document.addEventListener('keydown', (event) => {
    // The browser presses buttons with the keyboard, but not what is drawn in an SVG.
    const drawn = event.target instanceof SVGElement && event.target.closest('[role=button]');
    if (drawn && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      drawn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
    const menu = find('.menu');
    if (!menu) return;
    const items = [...menu.querySelectorAll<HTMLElement>('button')];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) {
      event.preventDefault();
      items[(at + step + items.length) % items.length]?.focus();
    }
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') event.preventDefault();
      closeMenu(null, true);
    }
  });
}

let opener: HTMLElement | null = null;

function closeMenu(pressed: Element | null | undefined, back = false): void {
  const menu = find('.menu');
  if (!menu || (pressed && pressed === opener)) return;
  menu.remove();
  opener?.setAttribute('aria-expanded', 'false');
  if (back) opener?.focus();
  opener = null;
}

/** A menu under the button that opens it; pressing the button again closes it. */
export function toggleMenu(button: HTMLElement, items: Html): void {
  const again = opener === button;
  opener = opener === button ? null : opener;
  closeMenu(null);
  button.setAttribute('aria-expanded', 'false');
  if (again) return;
  const menu = document.createElement('div');
  menu.className = 'menu';
  menu.setAttribute('role', 'menu');
  menu.innerHTML = items.text;
  document.body.append(menu);
  const at = button.getBoundingClientRect();
  const { innerWidth: width, innerHeight: height } = window;
  const below = at.bottom + 4 + menu.offsetHeight < height;
  menu.style.left = `${Math.max(6, Math.min(at.left, width - menu.offsetWidth - 6))}px`;
  menu.style.top = `${below ? at.bottom + 4 : Math.max(6, at.top - menu.offsetHeight - 4)}px`;
  button.setAttribute('aria-expanded', 'true');
  opener = button;
  find('button', menu)?.focus({ preventScroll: true });
}

let hiding: ReturnType<typeof setTimeout> | undefined;

/** Says what happened, with a way back when there is one. */
export function toast(text: string, undo?: { name: string; run: () => unknown }): void {
  const box = find('#toast');
  if (!box) return;
  clearTimeout(hiding);
  box.innerHTML = html`<span>${text}</span>${undo && html`<button>${undo.name}</button>`}`.text;
  box.hidden = false;
  hiding = setTimeout(() => (box.hidden = true), undo ? 6500 : 3200);
  const button = find('button', box);
  if (!button || !undo) return;
  button.onclick = () => {
    box.hidden = true;
    void undo.run();
  };
}

/** Pages have no clipboard permission: only the copy command, and only from a press. */
export function copy(text: string): void {
  const area = document.createElement('textarea');
  area.value = text;
  area.className = 'vh';
  document.body.append(area);
  area.select();
  const copied = document.execCommand('copy');
  area.remove();
  toast(t(copied ? 'copied' : 'notCopied'));
}

/** Opens Radicle in the browser. Orca asks the first time. */
export function openRadicle(url: string, path = '/'): void {
  void window.orca.shell?.openExternal(url + path).catch(() => undefined);
}
