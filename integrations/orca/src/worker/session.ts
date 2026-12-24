import type { OrcaWorkerApi } from 'orca/worker';
import { parseAddress } from '../address';
import type { Session } from '../protocol';
import { call, RadicleError, type Connection } from './client';

/** The address is kept with its token, so a token never goes to another address. */
const KEY = 'connection';

type Me = { handle: string; display_name: string; is_instance_admin: boolean };

async function whoami(connection: Connection): Promise<Session> {
  const me = await call<Me>(connection, '/me');
  return {
    url: connection.url,
    handle: me.handle,
    name: me.display_name,
    admin: me.is_instance_admin,
  };
}

export async function savedConnection(orca: OrcaWorkerApi): Promise<Connection | null> {
  const saved = await orca.secrets.get(KEY);
  if (!saved) return null;
  try {
    const { url, token } = JSON.parse(saved) as Partial<Connection>;
    return url && token ? { url, token } : null;
  } catch {
    return null;
  }
}

export async function connection(orca: OrcaWorkerApi): Promise<Connection> {
  const saved = await savedConnection(orca);
  if (!saved) throw new RadicleError({ kind: 'disconnected' });
  return saved;
}

export async function getSession(orca: OrcaWorkerApi): Promise<Session> {
  return whoami(await connection(orca));
}

/** Radicle shows a new token next to ready-made MCP commands that hold it: any of them works. */
const tokenIn = (pasted: string) =>
  /rdc_[0-9A-Za-z]{40}(?![0-9A-Za-z])/.exec(pasted)?.[0] ?? pasted.trim();

export async function connect(
  orca: OrcaWorkerApi,
  input: { url: string; token: string },
): Promise<Session> {
  const url = parseAddress(input.url);
  if (!url) throw new RadicleError({ kind: 'address' });
  const tried = { url, token: tokenIn(input.token) };
  // A header cannot carry spaces or line breaks: a token with them was not copied whole.
  if (!/^[\x21-\x7e]+$/.test(tried.token)) throw new RadicleError({ kind: 'token', url });
  const session = await whoami(tried);
  await orca.secrets.set(KEY, JSON.stringify(tried));
  return session;
}

export async function disconnect(orca: OrcaWorkerApi): Promise<true> {
  await orca.secrets.delete(KEY);
  return true;
}
