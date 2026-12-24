import type { TFunction } from 'i18next';
import type { Agent } from '../../../services/api/agents';

type Named = Pick<Agent, 'builtin' | 'handle' | 'role' | 'department'>;

function said(t: TFunction, agent: Named, field: 'role' | 'department'): string {
  const path = `agents.builtins.${agent.handle}.${field}`;
  const shipped = agent.builtin ? t(`${path}.shipped`, '') : '';
  return shipped && agent[field] === shipped ? t(`${path}.name`) : agent[field];
}

/** The agent's role. The ones that come with Radicle say it in the app's language, unless
 * someone wrote another. */
export const roleOf = (t: TFunction, agent: Named): string => said(t, agent, 'role');

/** The same for its department. */
export const departmentOf = (t: TFunction, agent: Named): string => said(t, agent, 'department');
