import { assert, beforeEach, test } from 'orca/testing';
import { card, optionsMenu, viewTools } from '../board/card';
import { addView, changeView, type View } from '../board/model';
import { setLocale } from '../ui/i18n';
import { createQueries } from '../ui/queries';
import { addable, boardSection, openingBox, stepAt } from './board';

const queries = createQueries(
  () => new Promise(() => {}),
  () => {},
);
const still = { renaming: null, moving: null };
const TICKET = { kind: 'ticket', ticket: 'PA-1' } as const;
const views = (): View[] => addView(addView([], TICKET), { kind: 'projects' });

beforeEach(() => setLocale('es'));

test('an empty board says what goes there and offers to add it', () => {
  assert.match(boardSection(undefined, queries, still).text, /role="status"/);
  const { text } = boardSection([], queries, still);
  assert.match(text, /Tu Pizarrón está vacío.*data-a="build".*data-a="add"/s);
  assert.ok(!text.includes('data-a="wall"'));
  const milestone = { project: 'PA', name: 'V2', target: null, done: 0, total: 1, active: 0 };
  assert.match(addable(milestone).text, /Olas de V2.*Carga de V2.*Tickets abiertos por proyecto/s);
  assert.ok(!addable(undefined).text.includes('Olas'));
});

test('pinned views go first and each card says what it does', () => {
  const [, ticket] = views();
  const pinned = changeView(views(), ticket!.id, { pinned: true, name: 'El de <hoy>' });
  const { text } = boardSection(pinned, queries, still);
  assert.ok(text.indexOf('El de &lt;hoy&gt;') < text.indexOf('Tickets abiertos por proyecto'));
  assert.match(text, /aria-label="Soltar: El de &lt;hoy&gt;"\s+aria-pressed="true"/);
  assert.match(text, /Mover El de &lt;hoy&gt;\. Usa las flechas arriba y abajo\./);

  const renaming = card(ticket!, queries, { ...still, renaming: ticket!.id }).text;
  assert.match(
    card({ ...ticket!, savedAt: '2026-01-05T20:07:00' }, queries, still).text,
    /La guardaste tú · 5 ene, 08:07/,
  );
  assert.match(renaming, /<input\s+id="name"\s+value="PA-1"/);
  const onWall = card(ticket!, queries, still, true).text;
  assert.ok(onWall.includes('data-a="show"') && !onWall.includes('data-a="pin"'));
  const menu = optionsMenu(ticket!, { up: false, down: true }).text;
  assert.ok(menu.includes('Bajar') && !menu.includes('Subir'));
  assert.match(viewTools(TICKET).text, /data-source="{&quot;kind&quot;:&quot;ticket&quot;/);
});

test('asks before creating the file Orca needs, and says when there is nowhere to open it', () => {
  assert.equal(openingBox(null), null);
  const text = (state: 'asking' | 'nowhere' | 'remote') => {
    const box = openingBox({ state, workspace: 'tienda', source: null });
    return box && typeof box === 'object' && 'text' in box ? box.text : '';
  };
  assert.match(
    text('asking'),
    /Falta un archivo en tienda.*radicle\.radicle-board.*Crear y abrir/s,
  );
  assert.match(text('remote'), /tienda está en otra computadora/);
  assert.ok(!text('nowhere').includes('data-a="create"'));
});

test('a dragged card takes the place of its neighbor past the middle', () => {
  const boxes = [
    { id: 'a', top: 0, height: 100 },
    { id: 'b', top: 110, height: 60 },
    { id: 'c', top: 180, height: 200 },
  ];
  assert.equal(stepAt(120, boxes, 'b'), 0);
  assert.equal(stepAt(49, boxes, 'b'), -1);
  assert.equal(stepAt(281, boxes, 'b'), 1);
  assert.equal(stepAt(-20, boxes, 'a'), 0);
  assert.equal(stepAt(900, boxes, 'c'), 0);
});
