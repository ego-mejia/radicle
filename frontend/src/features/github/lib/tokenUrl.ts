/** GitHub's page to create a fine-grained token with everything already chosen: its name, who
 * owns the repo, how long it lasts and the only permissions Radicle uses (ADR 0067). */
export function tokenUrl(host: string, fullName: string, project: string): string {
  const query = new URLSearchParams({
    name: `Radicle ${project}`,
    description: `Radicle reads the issues, pull requests and branches of ${fullName}`,
    target_name: fullName.split('/')[0]!,
    expires_in: '90',
    issues: 'write',
    pull_requests: 'read',
    contents: 'read',
  });
  return `https://${host}/settings/personal-access-tokens/new?${query}`;
}

/** Fine-grained (github_pat_…) or classic; the server asks GitHub if it works. */
export const looksLikeToken = (text: string) => /^[A-Za-z0-9_]{20,255}$/.test(text);
