import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TICKET } from '../../../../../../test/fixtures';
import { renderWithProviders } from '../../../../../../test/renderWithProviders';
import { AgentTime } from '.';

const commit = (label: string, value: string) => {
  const input = screen.getByRole('spinbutton', { name: label });
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};

describe('AgentTime', () => {
  it('saves the minutes with agents and the wave', async () => {
    const patch = vi.fn();
    const ticket = { ...TICKET, milestone: 'V1', agent_minutes: 20 };
    renderWithProviders(<AgentTime ticket={ticket} patch={patch} can={() => true} />);
    await screen.findByRole('link', { name: 'See waves' });
    commit('With agents, at most (min)', '45');
    expect(patch).toHaveBeenLastCalledWith({ agent_minutes_max: 45 });
    commit('With agents (min)', '');
    expect(patch).toHaveBeenLastCalledWith({ agent_minutes: null });
    commit('Wave', '2');
    expect(patch).toHaveBeenLastCalledWith({ wave: 2 });
  });

  it('asks for the most only with a likely time, and for the wave only in a milestone', async () => {
    const ticket = { ...TICKET, milestone: null };
    renderWithProviders(<AgentTime ticket={ticket} patch={vi.fn()} can={() => false} />);
    expect(await screen.findByRole('spinbutton', { name: 'With agents (min)' })).toBeDisabled();
    expect(screen.getAllByRole('spinbutton')).toHaveLength(1);
  });
});
