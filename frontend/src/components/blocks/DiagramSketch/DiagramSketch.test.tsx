import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { DiagramSketch } from '.';
import { layout } from './layout';
import { parseSketch } from './parse';

const labels = (source: string) => parseSketch(source)?.nodes.map((n) => n.label);

describe('parseSketch', () => {
  it('reads the boxes and links of a flowchart', () => {
    const sketch = parseSketch(`flowchart LR
      %% a comment
      subgraph docker
      api["API (8000)"] -->|jobs| worker(Worker) & db[(Postgres)]
      end
      worker -- writes --> db
      web{¿Hay sesión?}:::ask -.-> api
      style api fill:#fff`);
    expect(sketch?.across).toBe(true);
    expect(sketch?.nodes.map((n) => n.label)).toEqual([
      'API (8000)',
      'Worker',
      'Postgres',
      '¿Hay sesión?',
    ]);
    expect(sketch?.links).toEqual([
      ['api', 'worker'],
      ['api', 'db'],
      ['worker', 'db'],
      ['web', 'api'],
    ]);
  });

  it('reads one written in a single line, and other kinds of diagram', () => {
    expect(labels('graph TD; A-->B; B-->C')).toEqual(['A', 'B', 'C']);
    expect(labels('stateDiagram-v2\n[*] --> Draft\nDraft --> Done : ok')).toEqual([
      '●',
      'Draft',
      'Done',
    ]);
    expect(labels('sequenceDiagram\nparticipant W as Web app\nW->>API: GET /me')).toEqual([
      'Web app',
      'API',
    ]);
    expect(labels('erDiagram\nTICKET ||--o{ COMMENT : has')).toEqual(['TICKET', 'COMMENT']);
  });

  it('has nothing to draw for the ones it does not know', () => {
    expect(parseSketch('gantt\ntitle A plan')).toBeNull();
    expect(parseSketch('flowchart LR')).toBeNull();
    expect(parseSketch('')).toBeNull();
  });
});

describe('DiagramSketch', () => {
  it('draws every box once, also when the diagram has a loop', async () => {
    renderWithProviders(
      <DiagramSketch source="graph TD; A-->B; B-->C; C-->A" label="Review cycle" />,
    );
    const drawing = await screen.findByRole('img', { name: 'Review cycle' });
    expect(drawing.querySelectorAll('rect')).toHaveLength(3);
    expect(drawing.querySelectorAll('g > path')).toHaveLength(3);
  });

  it('puts them one after the other, and the answers of a conversation do not count', () => {
    const at = (source: string) => {
      const { boxes, lines } = layout(parseSketch(source)!);
      return [boxes.map((b) => [b.id, b.x > 0, b.y > 0]), lines.length];
    };
    // Back to the start: C stays after B.
    expect(at('graph TD; A-->B; B-->C; C-->A')).toEqual([
      [
        ['A', false, false],
        ['B', false, true],
        ['C', false, true],
      ],
      3,
    ]);
    expect(at('sequenceDiagram\nW->>A: hi\nA->>D: who?\nD-->>A: her\nA-->>W: welcome')).toEqual([
      [
        ['W', false, false],
        ['A', true, false],
        ['D', true, false],
      ],
      2,
    ]);
  });
});
