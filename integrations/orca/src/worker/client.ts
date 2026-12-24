import type { Answer, Problem } from '../protocol';

export type Connection = { url: string; token: string };

const TIMEOUT_MS = 10_000;

/** Carries the problem a page explains; never the token. */
export class RadicleError extends Error {
  readonly problem: Problem;

  constructor(problem: Problem) {
    super(problem.kind);
    this.problem = problem;
  }
}

type Options = { method?: 'GET' | 'POST'; body?: unknown; signal?: AbortSignal };

/** One call to Radicle's API. Throws a RadicleError with what went wrong. */
export async function call<T>(
  { url, token }: Connection,
  path: string,
  { method = 'GET', body, signal }: Options = {},
): Promise<T> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${url}/api/v1${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/json',
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      // A redirect could carry the token to another address.
      redirect: 'error',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch {
    throw new RadicleError({ kind: 'offline', url });
  }
  if (response.status === 401) throw new RadicleError({ kind: 'token', url });
  const text = await response.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Something else answers at that address, not Radicle.
    throw new RadicleError({ kind: 'offline', url });
  }
  if (!response.ok) {
    const detail = (data as { detail?: unknown } | null)?.detail;
    // What Radicle says of a route it does not have, unlike a ticket it does not find.
    if (response.status === 404 && String(detail).startsWith('No API route')) {
      throw new RadicleError({ kind: 'older', url });
    }
    throw new RadicleError({
      kind: 'refused',
      detail: typeof detail === 'string' ? detail : `HTTP ${response.status}`,
    });
  }
  return data as T;
}

/** What a page gets: the data, or the problem to explain. Anything unexpected still throws. */
export async function answer<T>(work: () => Promise<T>): Promise<Answer<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (error instanceof RadicleError) return { ok: false, problem: error.problem };
    throw error;
  }
}
