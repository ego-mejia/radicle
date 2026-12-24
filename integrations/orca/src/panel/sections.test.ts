import { assert, beforeEach, test } from 'orca/testing';
import type { Approval, Branches, BranchRow, Milestone, Waves, WaveTicket } from '../protocol';
import { setLocale } from '../ui/i18n';
import { ago } from '../ui/pieces';
import { branchesSmall, projectOnScreen, rowsByTicket } from '../views/branches';
import { blocks, columns, waveId } from '../views/waves';
import { approvalsSection } from './approvals';
import { branchesSection } from './branches';
import { restore, type State } from './state';
import { milestoneId, pickMilestone, wavesSection } from './waves';

const state = (changes: Partial<State> = {}): State => ({
  ...restore({ getItem: () => null }),
  ...changes,
});
const milestone = (name: string, done: number): Milestone => ({
  project: 'PA',
  name,
  target: '2027-02-28',
  done,
  total: 2,
  active: 0,
});
const ticket = (key: string, category: 'todo' | 'done', minutes: number | null): WaveTicket => ({
  key,
  title: `Ticket ${key}`,
  status: { name: category, category },
  hours: 4,
  minutes,
  minutesMax: minutes && minutes * 2,
  waitsFor: key === 'PA-2' ? ['PA-1'] : [],
});
const load = (done: number, tickets: number) => ({
  tickets,
  done,
  hours: 8,
  minutes: 40,
  minutesMax: 90,
});
const WAVES: Waves = {
  project: 'PA',
  milestone: 'V2',
  total: load(1, 2),
  waves: [
    { number: 1, current: false, load: load(1, 1), tickets: [ticket('PA-1', 'done', 20)] },
    { number: 2, current: true, load: load(0, 1), tickets: [ticket('PA-2', 'todo', null)] },
  ],
};

const NOWHERE = { ok: true as const, data: { kind: 'nowhere' as const } };

beforeEach(() => setLocale('es'));

test('opens the milestone with work left and its wave under way', () => {
  const all = [milestone('V1', 2), milestone('V2', 1)];
  assert.equal(pickMilestone(all, null)?.name, 'V2');
  assert.equal(pickMilestone(all, milestoneId(milestone('V1', 2)))?.name, 'V1');
  assert.equal(pickMilestone([milestone('V1', 2)], 'gone')?.name, 'V1');
  const busy = [...all, { ...milestone('V3', 0), active: 2 }, { ...milestone('V4', 0), active: 1 }];
  assert.equal(pickMilestone(busy, null)?.name, 'V3');
  const web = { ...milestone('Sitio', 0), project: 'WEB' };
  assert.equal(pickMilestone([...busy, web], null, 'WEB')?.name, 'Sitio');
  assert.equal(pickMilestone(busy, null, 'WEB')?.name, 'V3');

  const answer = { ok: true as const, data: all };
  const waves = { ok: true as const, data: WAVES };
  const { text } = wavesSection(state(), answer, () => waves, NOWHERE);
  assert.match(text, /1 de 2.*40 min con agentes, hasta 90.*Para el 28 feb 2027/s);
  assert.match(text, /Ola 1.*Hecha.*Ola 2.*En curso/s);
  assert.match(text, /title="Ticket PA-2 · Espera a PA-1"/);
  assert.ok(!text.includes('Ticket PA-1'));

  const wave = WAVES.waves[0];
  assert.ok(wave);
  const closed = { [waveId(WAVES, wave)]: false };
  assert.ok(
    wavesSection(state({ closed }), answer, () => waves, NOWHERE).text.includes('Ticket PA-1'),
  );
});

test('says what to do without milestones or without tickets in one', () => {
  const none = { ok: true as const, data: [] };
  assert.match(
    wavesSection(state(), none, () => undefined, NOWHERE).text,
    /No hay milestones abiertos/,
  );
  const empty = { ok: true as const, data: { ...WAVES, waves: [] } };
  const one = { ok: true as const, data: [milestone('V2', 1)] };
  assert.match(wavesSection(state(), one, () => empty, NOWHERE).text, /todavía no tiene tickets/);
  const offline = { ok: false as const, problem: { kind: 'offline' as const, url: 'http://x' } };
  assert.match(
    wavesSection(state(), one, () => offline, NOWHERE).text,
    /no responde en http:\/\/x/,
  );
});

test('draws the milestone small and wide', () => {
  assert.match(blocks(WAVES).text, /class="done"\s+style="height:74px".*class="todo"/s);
  assert.match(blocks(WAVES).text, /Va en la ola 2.*<div class="current">.*Ola 2/s);
  assert.match(columns(WAVES).text, /class="current".*Ola 2.*Ticket PA-2/s);
});

const part = (state: 'merged' | 'ready' | 'working', name: string) => ({ state, name });
const FORM: BranchRow = {
  key: 'PA-2',
  title: 'Cobro <con> tarjeta',
  branch: 'feat/form',
  parts: [part('ready', 'feat/form'), part('working', 'feat/form')],
  added: 1500,
  removed: 0,
};
const MODEL: BranchRow = {
  ...FORM,
  key: 'PA-1',
  title: 'Modelo',
  parts: [part('merged', '#41'), part('merged', '#43')],
};
const LOOSE: BranchRow = { ...FORM, key: null, title: 'fix: tax', parts: [part('ready', 'fix')] };
const BRANCHES: Branches = {
  kind: 'branches',
  repository: 'tienda',
  trunk: 'main',
  prs: 2,
  groups: [
    { base: 'feat/v2', rows: [FORM, MODEL] },
    { base: null, rows: [LOOSE] },
  ],
};

test('draws each ticket with the branches it has, under the one they go into', () => {
  const { text } = branchesSection({ ok: true, data: BRANCHES });
  assert.match(text, /1 de 3 integradas.*2 PRs.*main.*feat\/v2.*PA-2.*&lt;con&gt;/s);
  assert.match(text, /1 de 2 listas.*\+1,500.*PA-1.*integrada.*#41 a #43.*fix: tax/s);
  assert.ok(!text.includes('−0'));
  assert.match(branchesSmall(BRANCHES).text, /feat\/v2.*PA-2.*1\/2.*PA-1.*2\/2/s);

  assert.match(branchesSection(undefined).text, /role="status"/);
  assert.match(branchesSection({ ok: true, data: { kind: 'none' } }).text, /no tiene git/);
  const none = { ...BRANCHES, groups: [] };
  assert.match(branchesSection({ ok: true, data: none }).text, /No hay ramas recientes/);
});

test('a ticket in a wave shows how much of it is written', () => {
  const rows = rowsByTicket({ ok: true, data: BRANCHES });
  assert.deepEqual([...rows.keys()], ['PA-2', 'PA-1']);
  assert.equal(projectOnScreen({ ok: true, data: BRANCHES }), 'PA');
  assert.equal(projectOnScreen(NOWHERE), null);
  const { text } = columns(WAVES, rows);
  assert.match(text, /Ticket PA-2.*1 de 2 listas.*class="ready".*class="working"/s);
  assert.ok(!text.includes('class="merged"'));

  const [first, second] = WAVES.waves;
  assert.ok(first && second);
  const working = { ...ticket('PA-2', 'todo', 5), status: { name: '', category: 'in_progress' } };
  const waves = { ...WAVES, waves: [first, { ...second, tickets: [working] }] } as Waves;
  assert.match(blocks(waves, rows).text, /class="some".*<b style="width:50%">/s);
  assert.equal(rowsByTicket({ ok: true, data: { kind: 'nowhere' } }).size, 0);
});

const SKILL: Approval = {
  kind: 'skill',
  id: 'skill:notas:1',
  title: 'Notas · v1',
  who: 'claude',
  at: '2026-12-22T10:00:00Z',
  note: '<nota>',
  decide: { kind: 'skill', slug: 'notas', number: 1 },
};
const FLOW: Approval = {
  ...SKILL,
  kind: 'flow',
  id: 'flow:PA-3:2',
  decide: { kind: 'flow', ticket: 'PA-3' },
};
const admin = { url: 'http://x', handle: 'monica', name: 'Mónica', admin: true };

test('asks twice before deciding, and for the reason only where it fits', () => {
  const show = (changes: Partial<State>, ...data: Approval[]) =>
    approvalsSection(state({ session: admin, ...changes }), { ok: true, data }).text;
  const first = show({}, SKILL);
  assert.match(first, /&lt;nota&gt;.*data-approve="1".*Aprobar.*Rechazar/s);
  assert.ok(!first.includes('data-a="confirm"'));

  const second = show({ deciding: { id: SKILL.id, approve: true } }, SKILL, FLOW);
  assert.match(second, /desde ahora.*data-a="confirm"/s);
  assert.ok(!second.includes('<textarea'));
  assert.match(
    show({ deciding: { id: FLOW.id, approve: false } }, FLOW),
    /Qué le falta.*textarea/s,
  );
});

test('leaves each decision to who can take it', () => {
  const member = state({ session: { ...admin, admin: false } });
  const { text } = approvalsSection(member, { ok: true, data: [SKILL] });
  assert.match(text, /quien administra Radicle/);
  assert.ok(!text.includes('data-a="decide"'));
  assert.match(approvalsSection(member, { ok: true, data: [FLOW] }).text, /data-a="decide"/);

  const question = { ...FLOW, decide: null };
  const page = { ...question, kind: 'docs' as const };
  const { text: read } = approvalsSection(member, { ok: true, data: [question, page] });
  assert.match(read, /Responder en Radicle.*Leer en Radicle/s);
  assert.match(approvalsSection(member, { ok: true, data: [] }).text, /Nada espera/);
});

test('says how long ago in the largest unit that fits', () => {
  const now = Date.parse('2026-12-23T12:00:00Z');
  setLocale('en');
  assert.equal(ago('2026-12-23T11:59:50Z', now), 'this minute');
  assert.equal(ago('2026-12-23T09:30:00Z', now), '2 hr. ago');
  assert.equal(ago('2026-12-22T10:00:00Z', now), 'yesterday');
});
