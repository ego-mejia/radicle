/** Markup that is safe to put on the page: everything in it went through `html`. */
export class Html {
  readonly text: string;

  constructor(text: string) {
    this.text = text;
  }
}

export type Piece = Html | string | number | boolean | null | undefined | Piece[];

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function write(piece: Piece): string {
  if (piece instanceof Html) return piece.text;
  if (Array.isArray(piece)) return piece.map(write).join('');
  if (piece === null || piece === undefined || typeof piece === 'boolean') return '';
  return String(piece).replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c);
}

/** Builds markup. What goes between the braces is escaped unless it is markup itself, so a
 * ticket's title can never become part of the page. Lists are joined; false and null, nothing. */
export function html(strings: TemplateStringsArray, ...pieces: Piece[]): Html {
  return new Html(strings.reduce((out, part, i) => out + write(pieces[i - 1]) + part));
}
