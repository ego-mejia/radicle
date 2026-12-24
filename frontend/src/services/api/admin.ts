import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];
export type UserRow = S['UserRow'];

export const adminKeys = {
  users: ['admin', 'users'] as const,
  tokens: (handle: string) => ['admin', 'tokens', handle] as const,
  mcpTools: ['admin', 'mcp-tools'] as const,
  network: ['admin', 'local-network'] as const,
};

export type McpTool = S['McpToolOut'];

/** Every MCP tool with its group, to choose what an agent may call. */
export async function fetchMcpTools(): Promise<McpTool[]> {
  return unwrap(await api.GET('/api/v1/mcp/tools'));
}

export async function fetchUsers(): Promise<UserRow[]> {
  const users: UserRow[] = [];
  let cursor: string | undefined;
  do {
    const page = unwrap(
      await api.GET('/api/v1/users', { params: { query: { limit: 200, cursor } } }),
    );
    users.push(...page.items);
    cursor = page.next_cursor ?? undefined;
  } while (cursor);
  return users;
}

export async function createUser(body: {
  handle: string;
  display_name: string;
  email: string;
  is_instance_admin?: boolean;
}) {
  return unwrap(await api.POST('/api/v1/users', { body }));
}

export type Invite = S['InviteOut'];

/** Another link for someone who lost theirs or forgot their password. */
export async function inviteUser(handle: string): Promise<Invite> {
  return unwrap(await api.POST('/api/v1/users/{handle}/invite', { params: { path: { handle } } }));
}

export type LocalNetwork = S['LocalNetworkOut'];

/** Whether others on this Mac's network can enter; null on a server, which has no such door. */
export async function fetchLocalNetwork(): Promise<LocalNetwork | null> {
  const result = await api.GET('/api/v1/desktop/network');
  return result.response.status === 404 ? null : unwrap(result);
}

export async function setLocalNetwork(enabled: boolean): Promise<LocalNetwork> {
  return unwrap(await api.PUT('/api/v1/desktop/network', { body: { enabled } }));
}

export async function createAgent(body: {
  handle: string;
  display_name: string;
  mcp_tools?: string[] | null;
}) {
  return unwrap(await api.POST('/api/v1/agents', { body }));
}

export async function patchUser(
  handle: string,
  body: {
    display_name?: string;
    is_active?: boolean;
    is_instance_admin?: boolean;
    password?: string;
    mcp_tools?: string[] | null;
  },
) {
  return unwrap(await api.PATCH('/api/v1/users/{handle}', { params: { path: { handle } }, body }));
}

export async function fetchUserTokens(handle: string) {
  return unwrap(await api.GET('/api/v1/users/{handle}/tokens', { params: { path: { handle } } }))
    .items;
}

export async function createAgentToken(handle: string, name: string) {
  return unwrap(
    await api.POST('/api/v1/users/{handle}/tokens', {
      params: { path: { handle } },
      body: { name },
    }),
  );
}

export async function revokeUserToken(handle: string, id: string) {
  unwrap(
    await api.DELETE('/api/v1/users/{handle}/tokens/{token_id}', {
      params: { path: { handle, token_id: id } },
    }),
  );
}
