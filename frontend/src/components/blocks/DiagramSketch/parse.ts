// Enough of Mermaid to draw a small picture of a diagram: its boxes and what joins them.
// Pages draw the real one; a view in the chat is a single file, where all of Mermaid (over a
// megabyte) doesn't fit.

export type SketchNode = { id: string; label: string };
export type Sketch = { nodes: SketchNode[]; links: [string, string][]; across: boolean };

const SKIP =
  /^\s*(?:%%|subgraph\b|end\b|style\b|classDef\b|class\b|click\b|linkStyle\b|direction\b|note\b)/i;
const SHAPES: Record<string, string> = { '[': ']', '(': ')', '{': '}', '>': ']' };
const LINK = /^\s*(?:<?(?:--+|==+|-\.+-?)(?:\s*[^->=|.\s][^->=|]*?\s*(?:--+|==+|\.+-))?[>xo]?)\s*/;
const ID = /^\s*([\p{L}\p{N}_.-]*[\p{L}\p{N}_])/u;

/** What a box says, without its shape: `[(Postgres)]` is Postgres, `"API (8000)"` stays whole. */
function clean(text: string): string {
  const plain = text
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/["`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const inside = /^(?:\((.*)\)|\[(.*)\]|\{(.*)\}|[/\\](.*)[/\\])$/.exec(plain);
  return inside ? clean(inside.slice(1).find((part) => part !== undefined) ?? '') : plain;
}

class Reader {
  nodes = new Map<string, SketchNode>();
  links: [string, string][] = [];

  add(id: string, label?: string) {
    const known = this.nodes.get(id);
    if (!known) this.nodes.set(id, { id, label: label || id });
    else if (label) known.label = label;
  }

  link(from: string, to: string) {
    if (!this.links.some(([a, b]) => a === from && b === to)) this.links.push([from, to]);
  }

  /** `a[API] --> b(Worker) & c`, one statement. */
  flow(line: string) {
    let rest = line;
    let before: string[] = [];
    while (rest.trim()) {
      const here: string[] = [];
      for (;;) {
        const id = ID.exec(rest);
        if (!id) return;
        rest = rest.slice(id[0].length);
        const close = SHAPES[rest[0] ?? ''];
        let label: string | undefined;
        if (close) {
          const end = this.endOfShape(rest, rest[0]!, close);
          label = clean(rest.slice(1, end));
          rest = rest.slice(end + 1);
        }
        rest = rest.replace(/^:::[\w-]+/, '');
        this.add(id[1]!, label);
        here.push(id[1]!);
        const and = /^\s*&/.exec(rest);
        if (!and) break;
        rest = rest.slice(and[0].length);
      }
      for (const a of before) for (const b of here) this.link(a, b);
      const link = LINK.exec(rest);
      if (!link) return;
      rest = rest.slice(link[0].length).replace(/^\|[^|]*\|/, '');
      before = here;
    }
  }

  private endOfShape(text: string, open: string, close: string) {
    let depth = 0;
    let quoted = false;
    for (let i = 0; i < text.length; i += 1) {
      const c = text[i];
      if (c === '"') quoted = !quoted;
      else if (quoted) continue;
      else if (c === open && open !== '>') depth += 1;
      else if (c === close && (open === '>' || --depth === 0)) return i;
    }
    return text.length;
  }
}

/** The boxes and links of a flowchart, a state, a sequence or an entity diagram; null for any
 * other kind and for one that says nothing to draw. */
export function parseSketch(source: string, most = 14): Sketch | null {
  const lines = source
    .replace(/^---[\s\S]*?\n---\s*\n/, '')
    .split(/[\n;]/)
    .filter((line) => line.trim() && !line.trim().startsWith('%%'));
  const head = lines.shift()?.trim() ?? '';
  const flow = /^(?:flowchart|graph)\b\s*(\w+)?/i.exec(head);
  const states = /^stateDiagram/i.test(head);
  const talk = /^sequenceDiagram/i.test(head);
  const entities = /^erDiagram/i.test(head);
  if (!flow && !states && !talk && !entities) return null;
  const read = new Reader();
  for (const line of lines) {
    if (SKIP.test(line)) continue;
    if (flow) {
      read.flow(line);
      continue;
    }
    const who = /^\s*(?:participant|actor)\s+(\S+)(?:\s+as\s+(.+))?$/i.exec(line);
    if (who) read.add(who[1]!, who[2] && clean(who[2]));
    const pair = states
      ? /^\s*(\[\*\]|\w+)\s*-->\s*(\[\*\]|\w+)/.exec(line)
      : talk
        ? /^\s*([^\s:+-]+)\s*-{1,2}(?:>>|>|x|\))\s*[+-]?\s*([^\s:+-]+)\s*:/.exec(line)
        : /^\s*([\w-]+)\s+[|}o][|o{}.\-|]+\s+([\w-]+)\s*:/.exec(line);
    if (!pair) continue;
    const [a, b] = [pair[1]!, pair[2]!].map((id) => (id === '[*]' ? '●' : id)) as [string, string];
    read.add(a);
    read.add(b);
    read.link(a, b);
  }
  const nodes = [...read.nodes.values()].slice(0, most);
  const kept = new Set(nodes.map((n) => n.id));
  const links = read.links.filter(([a, b]) => a !== b && kept.has(a) && kept.has(b));
  if (!nodes.length) return null;
  return { nodes, links, across: talk || /^(LR|RL)$/i.test(flow?.[1] ?? '') };
}
