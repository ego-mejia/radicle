import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { TicketsTab } from '.';

describe('TicketsTab', () => {
  it('asks for every ticket of the agent and names the MCP tools that do the same', async () => {
    const calls = mockFetch({
      'GET /api/v1/tickets': { status: 200, body: { items: [], total: 0, next_cursor: null } },
    });
    renderWithProviders(<TicketsTab handle="bolt" />);
    expect(await screen.findByText('This agent has no tickets yet.')).toBeInTheDocument();
    expect(decodeURIComponent(calls[0]!.path)).toContain('assignee = bolt ORDER BY updated DESC');
    expect(screen.getByText('search_tickets assignee = bolt')).toBeInTheDocument();
  });
});
