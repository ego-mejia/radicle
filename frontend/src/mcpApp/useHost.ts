// The MCP Apps bridge: JSON-RPC 2.0 over postMessage with the chat that draws this view
// (Orca, Claude Desktop, claude.ai). The host sends the tool's input and result and its
// theme; the view tells it its height and can call tools.

import { useEffect, useState } from 'react';

const PROTOCOL = '2026-01-26';

export type HostContext = { theme?: 'light' | 'dark'; locale?: string };
export type ToolResult = {
  structuredContent?: unknown;
  content?: { text?: string }[];
  isError?: boolean;
};
type Message = {
  id?: number | string;
  method?: string;
  params?: Record<string, unknown>;
  result?: unknown;
  error?: { message?: string };
};

let nextId = 1;
const waiting = new Map<number | string, (reply: Message) => void>();

function post(message: Message) {
  window.parent.postMessage({ jsonrpc: '2.0', ...message }, '*');
}

/** Ask the host something and wait for its answer. */
export function request(method: string, params: Record<string, unknown>): Promise<unknown> {
  const id = nextId++;
  post({ id, method, params });
  return new Promise((resolve, reject) => {
    waiting.set(id, (reply) =>
      reply.error ? reject(new Error(reply.error.message ?? method)) : resolve(reply.result),
    );
  });
}

/** Call another of Radicle's tools through the chat, as the person who has it open. */
export async function callTool<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const reply = (await request('tools/call', { name, arguments: args })) as ToolResult;
  if (reply.isError) throw new Error(reply.content?.[0]?.text ?? name);
  return reply.structuredContent as T;
}

/** Say something in the chat as the person: the agent reads it like any message of theirs. */
export const say = (text: string) =>
  request('ui/message', { role: 'user', content: [{ type: 'text', text }] });

/** Open a page outside the chat: this view sits in a frame that can't. */
export const openLink = (url: string) => request('ui/open-link', { url });

/** What this chat lets a view do. */
export type Allowed = { tools: boolean; message: boolean; links: boolean };

/** What the host has told this view so far: its context, the tool's arguments and result, and
 * what the view may do. */
export function useHost() {
  const [context, setContext] = useState<HostContext>({});
  const [args, setArgs] = useState<Record<string, unknown>>({});
  const [result, setResult] = useState<ToolResult | null>(null);
  const [can, setCan] = useState<Allowed>({ tools: false, message: false, links: false });

  useEffect(() => {
    const onMessage = (event: MessageEvent<Message>) => {
      if (event.source !== window.parent || !event.data || typeof event.data !== 'object') return;
      const { id, method, params = {} } = event.data;
      if (method === undefined && id !== undefined) {
        waiting.get(id)?.(event.data);
        waiting.delete(id);
      } else if (method === 'ui/notifications/tool-input') {
        setArgs((params.arguments as Record<string, unknown>) ?? {});
      } else if (method === 'ui/notifications/tool-result') {
        setResult(params as ToolResult);
      } else if (method === 'ui/notifications/host-context-changed') {
        setContext((now) => ({ ...now, ...(params as HostContext) }));
      } else if (id !== undefined) {
        post({ id, result: {} }); // ping and teardown: nothing to clean up
      }
    };
    window.addEventListener('message', onMessage);
    request('ui/initialize', {
      protocolVersion: PROTOCOL,
      appInfo: { name: 'radicle-view-blocks', version: '1' },
      appCapabilities: {},
    })
      .then((reply) => {
        const host = reply as { hostContext?: HostContext; hostCapabilities?: object };
        setContext(host.hostContext ?? {});
        const has = host.hostCapabilities ?? {};
        setCan({
          tools: 'serverTools' in has,
          message: 'message' in has,
          links: 'openLinks' in has,
        });
        post({ method: 'ui/notifications/initialized', params: {} });
      })
      .catch(() => undefined);
    const height = () => document.documentElement.scrollHeight;
    const resize =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() =>
            post({ method: 'ui/notifications/size-changed', params: { height: height() } }),
          );
    resize?.observe(document.body);
    return () => {
      window.removeEventListener('message', onMessage);
      resize?.disconnect();
    };
  }, []);

  return { context, args, result, can };
}
