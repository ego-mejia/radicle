import type { Note } from '../../../services/api/notebook';

/** A pending entry for tests; override what the test is about. */
export function note(over: Partial<Note> = {}): Note {
  return {
    id: over.text ?? 'n1',
    text: 'Revisar el PR de Mónica',
    due_date: null,
    links: [],
    tags: [],
    ticket: null,
    branch: null,
    source: null,
    images: [],
    started_at: null,
    closed_at: null,
    created_at: '2026-12-21T15:00:00Z',
    updated_at: '2026-12-21T15:00:00Z',
    ...over,
  };
}
