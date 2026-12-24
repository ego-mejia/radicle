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

/** Hosts where plain http stays inside this machine or the local network. */
function isLocal(host: string): boolean {
  if (host === 'localhost' || host === '[::1]' || /\.(localhost|local|test)$/.test(host)) {
    return true;
  }
  const part = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(host);
  if (!part) return false;
  const [a, b] = [Number(part[1]), Number(part[2])];
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

/** The address Radicle answers at, or null when the token should not travel there: outside the
 * local network it needs https. */
export function parseAddress(text: string): string | null {
  const typed = text.trim();
  let url: URL;
  try {
    url = new URL(/^[a-z]+:\/\//i.test(typed) ? typed : `http://${typed}`);
  } catch {
    return null;
  }
  const safe = url.protocol === 'https:' || (url.protocol === 'http:' && isLocal(url.hostname));
  if (!safe || url.username || url.password) return null;
  return url.origin + url.pathname.replace(/\/+$/, '');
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
