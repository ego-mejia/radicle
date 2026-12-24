import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '../../../../../../i18n';
import type { ProjectDetail } from '../../../../../../services/api/types';
import { PROJECT } from '../../../../../../test/fixtures';
import { mockFetch, renderWithProviders } from '../../../../../../test/renderWithProviders';
import { EstimateHint } from '.';

const ANSWER = {
  project: 'PA',
  estimate_hours: 2,
  agent_minutes: 12,
  agent_minutes_max: 27,
  source: 'project',
  tickets: 40,
  similar: null,
  suggested_hours: null,
};
const rayo = { handle: 'rayo', display_name: 'Rayo', builtin: true, is_active: true };
const withRayo = {
  ...PROJECT,
  members: [...PROJECT.members, { ...PROJECT.members[0]!, handle: 'rayo' }],
} as ProjectDetail;

function setup(project: ProjectDetail, hours: number) {
  const calls = mockFetch({
    'GET /api/v1/projects/PA/calibrated-estimate': { status: 200, body: ANSWER },
    'GET /api/v1/agents': { status: 200, body: [rayo] },
  });
  renderWithProviders(<EstimateHint project={project} estimate={{ hours, type: 'task' }} />);
  return calls;
}

describe('EstimateHint', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('says how long it takes with agents, and that Rayo comments it', async () => {
    setup(withRayo, 2);
    expect(await screen.findByText('With agents: ~12m, up to 27m.')).toBeInTheDocument();
    expect(screen.getByText(/From 40 closed tickets of this project/)).toBeInTheDocument();
    expect(await screen.findByText(/Rayo comments it when you create/)).toBeInTheDocument();
  });

  it('does not promise a comment where Rayo is not a member', async () => {
    setup(PROJECT as ProjectDetail, 2);
    const hint = await screen.findByText(/From 40 closed tickets/);
    expect(hint).not.toHaveTextContent('Rayo');
  });

  it('asks nothing without an estimate', () => {
    const calls = setup(withRayo, 0);
    expect(calls.some((c) => c.path.includes('calibrated-estimate'))).toBe(false);
    expect(screen.queryByText(/With agents/)).not.toBeInTheDocument();
  });
});
