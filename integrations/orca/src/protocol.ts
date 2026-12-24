/** What the pages ask the worker and what it answers. Both sides read it from here. */

/** Why Radicle did not answer, so the page can say what to do about it. */
export type Problem =
  | { kind: 'disconnected' }
  | { kind: 'offline'; url: string }
  | { kind: 'token'; url: string }
  | { kind: 'address' }
  | { kind: 'refused'; detail: string };

export type Answer<T> = { ok: true; data: T } | { ok: false; problem: Problem };

export type Session = { url: string; handle: string; name: string; admin: boolean };

declare module 'orca' {
  interface PluginRequests {
    /** Who the saved token belongs to. */
    'session.get': { output: Answer<Session> };
    /** Tries an address and a token, and keeps them when Radicle accepts both. */
    'session.connect': { input: { url: string; token: string }; output: Answer<Session> };
    /** Forgets the address and the token. */
    'session.disconnect': { output: Answer<true> };
  }
}
