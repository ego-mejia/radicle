import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

type Reply = { status?: number; body?: unknown; text?: string; headers?: Record<string, string> };
type Route = Reply | ((request: { query: URLSearchParams; body: unknown }) => Reply);

export type FakeRadicle = {
  url: string;
  /** `METHOD /path?query` of every call, in order. */
  calls: string[];
  bodies: unknown[];
  close: () => Promise<void>;
};

async function readBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : undefined;
}

/** As long as a real one. */
export const WHOLE_TOKEN = `rdc_${'aB3x'.repeat(10)}`;

/** A small HTTP server that answers like Radicle's API, for the worker's tests. Routes are
 * `METHOD /path` under `/api/v1`; it takes only the token `rdc_good`
 * and `WHOLE_TOKEN`. */
export async function fakeRadicle(routes: Record<string, Route>): Promise<FakeRadicle> {
  const calls: string[] = [];
  const bodies: unknown[] = [];
  const server: Server = createServer((request, response) => {
    void (async () => {
      const url = new URL(request.url ?? '/', 'http://fake');
      const path = url.pathname.replace('/api/v1', '');
      calls.push(`${request.method} ${path}${url.search}`);
      const body = await readBody(request);
      bodies.push(body);
      const route = routes[`${request.method} ${path}`];
      const allowed = ['rdc_good', WHOLE_TOKEN].some(
        (token) => request.headers.authorization === `Bearer ${token}`,
      );
      const reply: Reply = !allowed
        ? { status: 401, body: { detail: 'Invalid token.' } }
        : typeof route === 'function'
          ? route({ query: url.searchParams, body })
          : (route ?? { status: 404, body: { detail: `No ${path} here.` } });
      response.writeHead(reply.status ?? 200, {
        'content-type': 'application/json',
        ...reply.headers,
      });
      response.end(reply.text ?? JSON.stringify(reply.body ?? null));
    })();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    calls,
    bodies,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
