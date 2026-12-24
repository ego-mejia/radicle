/** GitHub's page to create a fine-grained token with everything already chosen: its name, who
 * owns the repo, how long it lasts and the only permissions Radicle uses (ADR 0067). It only
 * writes code when asked: to open pull requests and update branches from here (ADR 0084). */
export function tokenUrl(host: string, fullName: string, project: string, writes = false): string {
  const code = writes ? 'write' : 'read';
  const query = new URLSearchParams({
    name: `Radicle ${project}`,
    description: `Radicle ${writes ? 'works with' : 'reads'} the issues, pull requests and branches of ${fullName}`,
    target_name: fullName.split('/')[0]!,
    expires_in: '90',
    issues: 'write',
    pull_requests: code,
    contents: code,
    actions: 'read',
    statuses: 'read',
  });
  return `https://${host}/settings/personal-access-tokens/new?${query}`;
}

/** Fine-grained (github_pat_…) or classic; the server asks GitHub if it works. */
export const looksLikeToken = (text: string) => /^[A-Za-z0-9_]{20,255}$/.test(text);
