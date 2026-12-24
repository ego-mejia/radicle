/** The chats that can use Radicle's MCP server, and what each one takes to add it. */
export const HOSTS = ['orca', 'desktop', 'code'] as const;
export type Host = (typeof HOSTS)[number];

/** Where this Radicle answers MCP: the address the page was opened with. */
export const mcpUrl = (origin = window.location.origin) => `${origin}/mcp`;

const json = (server: object) => JSON.stringify({ mcpServers: { radicle: server } }, null, 2);

/** What to paste in each one, with a place for the token. */
export function snippet(host: Host, url: string, token: string): string {
  const header = `Authorization: Bearer ${token}`;
  if (host === 'code')
    return `claude mcp add --transport http radicle ${url} \\\n  --header "${header}"`;
  // Claude Desktop's file only starts programs; mcp-remote is one that talks to an address.
  if (host === 'desktop')
    return json({ command: 'npx', args: ['-y', 'mcp-remote', url, '--header', header] });
  return json({ type: 'http', url, headers: { Authorization: `Bearer ${token}` } });
}
