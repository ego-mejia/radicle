import { api, unwrap } from './client';
import type { components } from './schema';

type S = components['schemas'];
export type TeamRule = S['TeamRuleOut'];
export type TeamRules = S['TeamRulesOut'];

export const RULE_TYPE = 'rule';

export const ruleKeys = {
  // Under the submissions prefix: approving one takes it off the waiting ones.
  list: (project?: string) => ['folio', 'submissions', 'rules', project ?? 'all'] as const,
};

/** The team's rules (RAD-191): the published ones, and those waiting for you. */
export async function fetchRules(project?: string): Promise<TeamRules> {
  return unwrap(await api.GET('/api/v1/folio/rules', { params: { query: { project } } }));
}

/** A project's rules as lines for its CLAUDE.md. */
export const rulesMarkdown = (rules: TeamRule[]): string =>
  rules
    .map((r) => {
      const keys = r.cases.map((c) => c.key).join(', ');
      const parts = [r.rule, r.check].map((text) => text.replace(/\s*\n\s*/g, ' ').trim());
      return `- **${r.title}.** ${parts.filter(Boolean).join(' ')}${keys && ` (${keys})`}`;
    })
    .join('\n');
