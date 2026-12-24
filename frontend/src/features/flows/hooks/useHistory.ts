import { useCallback, useReducer } from 'react';
import type { Definition } from '../lib/definition';

type State = { past: Definition[]; now: Definition; next: Definition[]; typing: string | null };
type Change = (d: Definition) => Definition;
type Action =
  { do: 'change'; change: Change; typing: string | null } | { do: 'undo' } | { do: 'redo' };

const KEEP = 100;

function step(s: State, a: Action): State {
  if (a.do === 'undo') {
    const last = s.past.at(-1);
    if (!last) return s;
    return { past: s.past.slice(0, -1), now: last, next: [s.now, ...s.next], typing: null };
  }
  if (a.do === 'redo') {
    const [first, ...rest] = s.next;
    if (!first) return s;
    return { past: [...s.past, s.now], now: first, next: rest, typing: null };
  }
  const now = a.change(s.now);
  if (now === s.now) return s;
  // Typing in one field is one change to undo, not one per letter.
  const goesOn = a.typing !== null && a.typing === s.typing;
  const past = goesOn ? s.past : [...s.past, s.now].slice(-KEEP);
  return { past, now, next: [], typing: a.typing };
}

/** The flow being edited, with undo and redo. */
export function useHistory(first: Definition) {
  const [state, dispatch] = useReducer(step, {
    past: [],
    now: first,
    next: [],
    typing: null,
  });
  const change = useCallback(
    (f: Change, typing: string | null = null) => dispatch({ do: 'change', change: f, typing }),
    [],
  );
  return {
    now: state.now,
    change,
    undo: useCallback(() => dispatch({ do: 'undo' }), []),
    redo: useCallback(() => dispatch({ do: 'redo' }), []),
    canUndo: state.past.length > 0,
    canRedo: state.next.length > 0,
  };
}
