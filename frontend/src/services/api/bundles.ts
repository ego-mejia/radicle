/** The .radicle file (ADR 0054): share an agent, a skill or a prompt with another Radicle. */
export type BundleKind = 'agent' | 'skill' | 'prompt';

/** Where the .radicle file of an agent, a skill or an agent's prompt downloads from. */
export function bundleUrl(kind: BundleKind, ref: string): string {
  const id = encodeURIComponent(ref);
  if (kind === 'skill') return `/api/v1/skills/${id}/bundle`;
  return kind === 'prompt' ? `/api/v1/agents/${id}/prompt/bundle` : `/api/v1/agents/${id}/bundle`;
}
