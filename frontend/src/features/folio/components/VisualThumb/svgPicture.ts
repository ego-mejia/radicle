import type { Theme } from '../../../../styles/theme';
import { visualTheme } from '../VisualFrame/tokens';

/** A visual that is one SVG as the address of a picture, with the theme's colors inside: an
 * image runs no scripts and loads nothing. Null for HTML and for what isn't well formed,
 * which need the sandboxed frame. */
export function svgPicture(code: string, theme: Theme, reducedMotion: boolean): string | null {
  const doc = new DOMParser().parseFromString(code.trim(), 'text/html');
  const [svg, ...more] = [...doc.body.children, ...doc.head.children];
  if (svg?.localName !== 'svg' || more.length) return null;
  const { tokens, mode } = visualTheme(theme, reducedMotion);
  const style = doc.createElementNS('http://www.w3.org/2000/svg', 'style');
  const names = Object.entries(tokens).map(([k, v]) => `${k}:${v}`);
  const calm = reducedMotion ? '*{animation:none!important;transition:none!important}' : '';
  style.textContent = `svg{${names.join(';')};color:var(--rdc-text);font-family:var(--rdc-font)}${calm}`;
  svg.prepend(style);
  svg.setAttribute('data-theme', mode);
  const [, , width, height] = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
  // Without a size of its own, a picture is drawn at 300 x 150 whatever its shape.
  if (width && height) {
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
  }
  const text = new XMLSerializer().serializeToString(svg);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
}
