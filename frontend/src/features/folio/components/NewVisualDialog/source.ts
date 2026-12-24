import type { VisualKind } from '../../../../services/api/folioVisuals';
import type { DocNode } from '../DocContent/anchors';

/** What a person gave: a picture, or the source of an SVG, a page or a diagram. */
export type Source = { file: File; picture: string } | { code: string };

const MERMAID =
  /^\s*(?:%%[^\n]*\n\s*)*(?:flowchart|graph|sequenceDiagram|stateDiagram(?:-v2)?|erDiagram|classDiagram|gantt|journey|mindmap|timeline|pie|gitGraph|quadrantChart|C4\w+)\b/;
const FENCE = /^\s*```\s*(\w+)[^\n]*\n([\s\S]*?)\n?```\s*$/;
const ACTIVE = /<script\b|\son[a-z]+\s*=|<(?:button|input|select)\b/i;

type Read = {
  /** What to draw here; a chart's source is only drawn once it is saved. */
  block: DocNode | null;
  kind: VisualKind;
  /** Its format already says what it is. */
  fixed: boolean;
  /** What to send: Mermaid travels inside its fence. */
  code: string;
  /** The title it says it has. */
  title: string;
};

/** What the code a person pasted is; null when it is nothing that can be kept. */
export function readCode(code: string): Read | null {
  const [, language, body = ''] = FENCE.exec(code) ?? [];
  if (language === 'chart') return { block: null, kind: 'chart', fixed: true, code, title: '' };
  const diagram = language === 'mermaid' ? body : MERMAID.test(code) ? code.trim() : null;
  if (diagram !== null)
    return {
      block: { type: 'diagram', attrs: { source: diagram } },
      kind: 'diagram',
      fixed: true,
      code: '```mermaid\n' + diagram + '\n```',
      title: '',
    };
  if (language || !code.trim().startsWith('<')) return null;
  const titled = new DOMParser().parseFromString(code, 'text/html').querySelector('title');
  return {
    block: { type: 'visual', attrs: { code } },
    kind: ACTIVE.test(code) ? 'interactive' : 'diagram',
    fixed: false,
    code,
    title: titled?.textContent?.trim() ?? '',
  };
}

/** `diagrama-servicios_docker.svg` reads better as `Diagrama servicios docker`. */
export function titleOf(filename: string): string {
  const words = filename
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
