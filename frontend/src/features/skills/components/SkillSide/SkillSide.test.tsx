import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  makeClient,
  ME,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import type { SkillDetail } from '../../../../services/api/skills';
import { SkillSide } from '.';

const SKILL = {
  slug: 'diagrams',
  agents: ['bolt'],
  versions: [
    {
      number: 2,
      status: 'in_review',
      note: 'Shapes',
      created_by: 'bolt',
      created_at: '2026-12-18T10:00:00Z',
    },
    {
      number: 1,
      status: 'approved',
      note: '',
      created_by: null,
      created_at: '2026-12-01T10:00:00Z',
    },
  ],
} as unknown as SkillDetail;

const AGENTS = {
  status: 200,
  body: [
    { handle: 'bolt', display_name: 'Bolt', role: 'Backend', color: '#F0A33A' },
    { handle: 'lupa', display_name: 'Lupa', role: 'QA', color: null },
  ],
};

describe('SkillSide', () => {
  it('gives an admin a switch per agent', async () => {
    const calls = mockFetch({
      'GET /api/v1/agents': AGENTS,
      'PUT /api/v1/skills/diagrams/agents/lupa': { status: 200, body: {} },
    });
    renderWithProviders(
      <SkillSide skill={SKILL} />,
      makeClient({ ...ME, is_instance_admin: true }),
    );
    expect(await screen.findByRole('switch', { name: 'Bolt loads it' })).toBeChecked();
    await userEvent.click(screen.getByRole('switch', { name: 'Lupa loads it' }));
    expect(calls.some((c) => c.method === 'PUT' && c.path.endsWith('/agents/lupa'))).toBe(true);
  });

  it('lists the agents that load the skill and every version with its state', async () => {
    mockFetch({
      'GET /api/v1/agents': {
        status: 200,
        body: [
          { handle: 'bolt', display_name: 'Bolt', role: 'Backend', color: '#F0A33A' },
          { handle: 'lupa', display_name: 'Lupa', role: 'QA', color: null },
        ],
      },
    });
    renderWithProviders(<SkillSide skill={SKILL} />);
    const agents = await screen.findByRole('region', { name: 'Agents that load it' });
    expect(await within(agents).findByText('Bolt')).toBeInTheDocument();
    expect(within(agents).queryByText('Lupa')).not.toBeInTheDocument();
    const versions = screen.getByRole('region', { name: 'Versions' });
    expect(within(versions).getByText('To approve')).toBeInTheDocument();
    expect(within(versions).getByText('No note')).toBeInTheDocument();
  });
});
