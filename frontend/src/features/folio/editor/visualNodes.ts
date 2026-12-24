// The visual blocks of Folio 3.3 and 3.4 in the editor, with the server's names and
// attributes (schema.py). Each atom shows what the reader shows; its panel edits it.
// Lists (a chart's rows, a timeline's items) travel as JSON in their data attribute.

import { mergeAttributes, Node } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { ComparisonSideView } from '../components/ComparisonSideView';
import { SuiteNodeView } from '../components/SuiteNodeView';
import { caption, source } from './nodes';

const htmlName = (key: string) => `data-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

type Kind = 'text' | 'number' | 'json';

function attr(key: string, kind: Kind = 'text', fallback: unknown = null) {
  return {
    default: fallback,
    parseHTML: (el: HTMLElement) => {
      const raw = el.getAttribute(htmlName(key));
      if (raw === null) return fallback;
      if (kind === 'number') return Number(raw);
      if (kind === 'json') {
        try {
          return JSON.parse(raw) as unknown;
        } catch {
          return fallback;
        }
      }
      return raw;
    },
    renderHTML: (attrs: Record<string, unknown>) => {
      const value = attrs[key];
      if (value === null || value === undefined) return {};
      return { [htmlName(key)]: kind === 'json' ? JSON.stringify(value) : String(value) };
    },
  };
}

function suiteAtom(name: string, attrs: Record<string, ReturnType<typeof attr>>) {
  return Node.create({
    name,
    group: 'block',
    atom: true,
    selectable: true,
    draggable: true,
    addAttributes: () => attrs,
    parseHTML: () => [{ tag: `div[data-folio="${name}"]` }],
    renderHTML: ({ HTMLAttributes }) => [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-folio': name }),
    ],
    addNodeView: () => ReactNodeViewRenderer(SuiteNodeView),
  });
}

/** What people and agents find a visual by, besides its description (RAD-204). */
const about = { tags: attr('tags', 'json'), project: attr('project') };

export const Visual = suiteAtom('visual', {
  format: attr('format', 'text', 'svg'),
  code: attr('code', 'text', ''),
  title: attr('title'),
  description: attr('description', 'text', ''),
  kind: attr('kind'),
  ...about,
});
export const Diagram = suiteAtom('diagram', {
  language: attr('language', 'text', 'mermaid'),
  source: attr('source', 'text', ''),
  caption: attr('caption'),
  description: attr('description'),
  ...about,
});
export const Chart = suiteAtom('chart', {
  kind: attr('kind', 'text', 'bar'),
  title: attr('title'),
  data: attr('data', 'json'),
  source: attr('source'),
  description: attr('description'),
  ...about,
});
export const Image = suiteAtom('image', {
  assetId: attr('assetId'),
  src: attr('src'),
  alt: attr('alt'),
  caption: attr('caption'),
  size: attr('size'),
  align: attr('align'),
  kind: attr('kind'),
  ...about,
}).extend({
  // Copied somewhere else it is still a picture.
  renderHTML: ({ node, HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-folio': 'image' }),
    ['img', { src: source(node.attrs), alt: String(node.attrs.alt ?? '') }],
    ...caption(node.attrs),
  ],
});
export const Timeline = suiteAtom('timeline', { items: attr('items', 'json', []) });
export const Formula = suiteAtom('formula', { latex: attr('latex', 'text', '') });
export const PageList = suiteAtom('pageList', {
  label: attr('label', 'text', ''),
  limit: attr('limit', 'number'),
  space: attr('space'),
  order: attr('order'),
});

export const TicketTable = suiteAtom('ticketTable', {
  rql: attr('rql', 'text', ''),
  title: attr('title'),
  limit: attr('limit', 'number'),
});

export const TicketProgress = suiteAtom('ticketProgress', { title: attr('title') });

export const MilestoneWaves = suiteAtom('milestoneWaves', {
  project: attr('project', 'text', ''),
  milestone: attr('milestone', 'text', ''),
  view: attr('view'),
});

/** What "Copy for Docs" gives on a saved view, as the attributes of its block. */
export function customViewIn(text: string) {
  const found = /^::view\{id=([\w-]{36})(?: range=(week|month))?(?: title="([^"]*)")?\}$/.exec(
    text.trim(),
  );
  return found && { customView: found[1], range: found[2] ?? null, title: found[3] || null };
}

/** A saved view (RAD-178). Pasting its text puts the view itself. */
export const CustomView = suiteAtom('customView', {
  customView: attr('customView', 'text', ''),
  range: attr('range'),
  title: attr('title'),
}).extend({
  addProseMirrorPlugins() {
    const type = this.type;
    return [
      new Plugin({
        key: new PluginKey('folioViewPaste'),
        props: {
          handlePaste: (view, event) => {
            const attrs = customViewIn(event.clipboardData?.getData('text/plain') ?? '');
            if (!attrs || view.state.selection.$from.parent.type.spec.code) return false;
            view.dispatch(view.state.tr.replaceSelectionWith(type.create(attrs), false));
            return true;
          },
        },
      }),
    ];
  },
});

export const InlineFormula = Node.create({
  name: 'inlineFormula',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({ latex: attr('latex', 'text', '') }),
  parseHTML: () => [{ tag: 'span[data-folio="inlineFormula"]' }],
  renderHTML: ({ node, HTMLAttributes }) => [
    'span',
    mergeAttributes(HTMLAttributes, { 'data-folio': 'inlineFormula' }),
    `$${String(node.attrs.latex)}$`,
  ],
  renderText: ({ node }) => String(node.attrs.latex),
  addNodeView: () => ReactNodeViewRenderer(SuiteNodeView),
});

export const Comparison = Node.create({
  name: 'comparison',
  group: 'block',
  content: 'comparisonSide{2,3}',
  isolating: true,
  parseHTML: () => [{ tag: 'div[data-folio="comparison"]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-folio': 'comparison' }),
    0,
  ],
});

export const ComparisonSide = Node.create({
  name: 'comparisonSide',
  content: 'block+',
  isolating: true,
  addAttributes: () => ({ title: attr('title') }),
  parseHTML: () => [{ tag: 'div[data-folio="comparisonSide"]' }],
  renderHTML: ({ HTMLAttributes }) => [
    'div',
    mergeAttributes(HTMLAttributes, { 'data-folio': 'comparisonSide' }),
    0,
  ],
  addNodeView: () => ReactNodeViewRenderer(ComparisonSideView),
});

export const VISUAL_NODES = [
  Visual,
  Diagram,
  Chart,
  Image,
  Timeline,
  Formula,
  PageList,
  TicketTable,
  TicketProgress,
  MilestoneWaves,
  CustomView,
  InlineFormula,
  Comparison,
  ComparisonSide,
];
