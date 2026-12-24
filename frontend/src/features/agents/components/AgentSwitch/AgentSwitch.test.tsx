import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Agent } from '../../../../services/api/agents';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { AgentSwitch } from '.';

const LUPA = { handle: 'lupa', display_name: 'Lupa', is_active: false, builtin: true } as Agent;

describe('AgentSwitch', () => {
  it('turns an agent on in one click and says how its Claude connects', async () => {
    const calls = mockFetch({
      'PATCH /api/v1/users/lupa': { status: 200, body: { handle: 'lupa', is_active: true } },
    });
    renderWithProviders(<AgentSwitch agent={LUPA} showState />);
    expect(await screen.findByText('Off')).toBeInTheDocument();
    const toggle = screen.getByRole('switch', { name: 'Turn Lupa on or off' });
    expect(toggle).not.toBeChecked();
    fireEvent.click(toggle);
    await waitFor(() =>
      expect(calls).toContainEqual({
        method: 'PATCH',
        path: '/api/v1/users/lupa',
        body: { is_active: true },
      }),
    );
    expect(await screen.findByText(/Lupa is on\. Your Claude works as it/)).toBeInTheDocument();
  });

  it('turns it off and says why when the server refuses', async () => {
    mockFetch({
      'PATCH /api/v1/users/lupa': {
        status: 403,
        body: { status: 403, detail: 'Only instance admins manage users.', errors: [] },
      },
    });
    renderWithProviders(<AgentSwitch agent={{ ...LUPA, is_active: true }} />);
    fireEvent.click(await screen.findByRole('switch', { name: 'Turn Lupa on or off' }));
    expect(await screen.findByText('Only instance admins manage users.')).toBeInTheDocument();
  });
});
