import { describe, expect, it } from 'vitest';
import type { FlowStep } from '../../../services/api/flowRuns';
import { line as drawn, runStep } from '../test/fixtures';
import { addAfter, dropBlock, duplicate, extend, type Words } from './blocks';
import { changesOf } from './changes';
import { check } from './check';
import {
  addPort,
  connect,
  patchStage,
  removePort,
  removeStage,
  renamePort,
  slugify,
  stageOf,
  type Definition,
} from './definition';
import { arrange, nodeRect, placed } from './layout';
import { progressOf } from './progress';
import { freeSlug, fromSteps, STARTERS, starterSteps } from './starters';

const W: Words = {
  step: 'Paso',
  review: 'Revisión',
  approval: 'Aprobación',
  condition: 'Condición',
  repeat: 'Repetir',
  yes: 'Sí',
  no: 'No',
  ready: 'Listo',
  again: 'Otra vez',
  option: 'Opción',
};
const flow = (...names: string[]): Definition =>
  fromSteps(
    names.map((name) => ({ name, block: 'step' as const })),
    W,
    { role: 'Backend' },
  );
const line = (d: Definition) =>
  d.edges.map((e) => `${e.from}>${e.to}${e.when ? `:${e.when}` : ''}${e.max_loops ?? ''}`);
const apart = (d: Definition) => {
  const rects = d.stages.map(nodeRect);
  return rects.every((a, i) =>
    rects.every(
      (b, j) =>
        i === j || a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h,
    ),
  );
};

describe('building a flow', () => {
  it('starts as a line of steps that passes every check', () => {
    const d = flow('Construir', 'Probar');
    expect(line(d)).toEqual(['construir>probar']);
    expect(d.start).toBe('construir');
    expect(check(d)).toEqual([]);
  });

  it('adds a step at the end, or between two', () => {
    const d = addAfter(flow('Construir'), 'step', W, 'construir').definition;
    expect(line(d)).toEqual(['construir>paso']);
    const mid = addAfter(d, 'approval', W, 'construir');
    expect(line(mid.definition)).toEqual(['construir>aprobacion', 'aprobacion>paso']);
    expect(stageOf(mid.definition, mid.key)).toMatchObject({ gate: 'human', role: 'Backend' });
    expect(check(mid.definition)).toEqual([]);
    expect(apart(mid.definition)).toBe(true);
  });

  it('a condition comes with where each way goes', () => {
    const d = addAfter(flow('Construir', 'Probar'), 'condition', W, 'construir').definition;
    expect(line(d)).toEqual(['construir>condicion', 'condicion>probar:Sí', 'condicion>paso:No']);
    expect(check(d)).toEqual([]);
    expect(apart(d)).toBe(true);
  });

  it('a repeat goes back with a limit', () => {
    const d = addAfter(flow('Construir'), 'repeat', W, 'construir').definition;
    expect(line(d)).toEqual([
      'construir>repetir',
      'repetir>construir:Otra vez3',
      'repetir>paso:Listo',
    ]);
    expect(check(d)).toEqual([]);
  });

  it('gives a limit to a connection that closes a loop, and a condition to a second way', () => {
    const d = connect(flow('A', 'B', 'C'), 'b', 'out', 'a', 'Opción');
    expect(line(d)).toEqual(['a>b', 'b>c', 'b>a:Opción 23']);
    expect(check(d)).toEqual([]);
    expect(connect(d, 'b', 'out', 'a', 'Opción')).toBe(d);
    expect(connect(d, 'b', 'out', 'b', 'Opción')).toBe(d);
  });

  it('joins what a removed step had around it', () => {
    const d = flow('A', 'B', 'C');
    expect(line(removeStage(d, 'b'))).toEqual(['a>c']);
    expect(removeStage(d, 'a').start).toBe('b');
    expect(line(removeStage(d, 'c'))).toEqual(['a>b']);
    const one = flow('A');
    expect(removeStage(one, 'a')).toBe(one);
  });

  it('names, adds and removes ways out along with their connections', () => {
    let d = addPort(flow('A', 'B'), 'a', 'Opción');
    expect(stageOf(d, 'a')!.ports.out).toEqual(['Opción 1', 'Opción 2']);
    d = renamePort(d, 'a', 'Opción 1', 'Pasa');
    expect(d.edges[0]).toMatchObject({ port: 'Pasa', when: 'Pasa' });
    expect(check(d)).toEqual([{ code: 'openPort', stage: 'a', what: 'Opción 2', blocks: false }]);
    d = extend(d, 'a', 'Opción 2', W).definition;
    expect(check(d)).toEqual([]);
    d = removePort(d, 'a', 'Opción 2');
    expect(d.edges).toEqual([{ from: 'a', to: 'b', port: 'out', when: null, max_loops: null }]);
  });

  it('copies a step with its own name and place', () => {
    const { definition, key } = duplicate(flow('A', 'B'), 'a');
    expect(key).toBe('a-2');
    expect(stageOf(definition, key)).toMatchObject({ name: 'A 2', role: 'Backend' });
    expect(apart(definition)).toBe(true);
  });
});

describe('starters', () => {
  it('every one of them is whole', () => {
    for (const starter of STARTERS) {
      const d = fromSteps(starterSteps(starter, ((k: string) => k) as never), W, {
        role: 'Backend',
      });
      expect(check(d)).toEqual([]);
      expect(apart(d)).toBe(true);
    }
    expect(freeSlug('bug', ['bug', 'bug 2', 'x'])).toBe('bug-3');
  });
});

describe('checking a flow', () => {
  const codes = (d: Definition, known = {}) => check(d, known).map((p) => p.code);

  it('says what is missing', () => {
    const d = flow('A', 'B');
    expect(codes(patchStage(d, 'a', { name: ' ' }))).toEqual(['noName']);
    expect(codes(patchStage(d, 'a', { name: 'b' }))).toEqual(['sameName']);
    expect(codes(patchStage(d, 'a', { name: 'Done' }))).toEqual(['reservedName']);
    expect(codes(patchStage(d, 'a', { role: '' }))).toEqual(['nobody']);
    expect(
      codes(patchStage(d, 'a', { agent: 'x', skills: ['y'] }), { agents: [], skills: [] }),
    ).toEqual(['agentGone', 'skillGone']);
    expect(codes(dropBlock(d, 'step', W, { x: 0, y: 300 }).definition)).toEqual([
      'nobody',
      'loose',
    ]);
    expect(codes(connect(d, 'b', 'out', 'a', 'Opción'))).toEqual(['neverEnds']);
  });

  it('asks for a condition when there are several ways out', () => {
    const d = connect(flow('A', 'B', 'C'), 'a', 'out', 'c', 'Opción');
    expect(codes({ ...d, edges: d.edges.map((e) => ({ ...e, when: null })) })).toEqual(['noWhen']);
    expect(codes({ ...d, edges: d.edges.map((e) => ({ ...e, when: 'Sí' })) })).toEqual([
      'sameWhen',
    ]);
  });
});

describe('placing a flow', () => {
  it('spreads out the stages that came one over another, and leaves the rest', () => {
    const d = connect(flow('A', 'B', 'C'), 'a', 'out', 'c', 'Opción');
    const heap = { ...d, stages: d.stages.map((s) => ({ ...s, position: { x: 0, y: 0 } })) };
    expect(apart(placed(heap))).toBe(true);
    expect(placed(d)).toBe(d);
    expect(arrange(heap).stages.map((s) => s.position.x)).toEqual([0, 340, 340]);
  });

  it('makes slugs the server takes', () => {
    expect(slugify('  ¡Añadir una función! ')).toBe('anadir-una-funcion');
    expect(slugify('日本')).toBe('');
  });
});

describe('a run on the board', () => {
  const steps = (...all: [string, FlowStep['status']][]) => ({
    steps: all.map(([stage, status], i) => runStep(i + 1, stage, status)),
  });

  it('paints what is done and the way it took', () => {
    const { looks, passed } = progressOf(steps(['a', 'done'], ['b', 'done'], ['c', 'approval']));
    expect(looks).toEqual({ a: 'done', b: 'done', c: 'approval' });
    expect([...passed]).toEqual(['a>b', 'b>c']);
  });

  it('takes back what comes after a step it returned to', () => {
    const back = steps(['a', 'done'], ['b', 'done'], ['c', 'done'], ['b', 'running']);
    expect(progressOf(back).looks).toEqual({ a: 'done', b: 'running' });
    // Sent back by a person: the same step, once more.
    const again = steps(['a', 'done'], ['b', 'returned'], ['b', 'ready']);
    expect(progressOf(again).looks).toEqual({ a: 'done', b: 'ready' });
  });

  it('sends only what changed for the ticket', () => {
    const { stages } = drawn('Build', 'Test');
    expect(changesOf(stages, { build: { agent: 'agent-qa', role: 'QA', skills: [] } })).toEqual({
      build: { agent: 'agent-qa' },
    });
    expect(changesOf(stages, { build: { agent: 'agent-backend' } })).toEqual({});
  });
});
