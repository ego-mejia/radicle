import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { TicketList } from '.';

describe('TicketList', () => {
  it('shows each ticket with its key, status, owner and due date', async () => {
    const tickets = [
      { key: 'RAD-151', title: 'Kit', status: 'In progress', assignee: 'monica', due: 'Dec 30' },
      { key: 'RAD-158', title: 'Catalog', note: 'waits on RAD-151' },
    ];
    renderWithProviders(<TicketList tickets={tickets} />);
    const rows = within(await screen.findByRole('list', { name: 'Tickets' })).getAllByRole(
      'listitem',
    );
    expect(rows[0]).toHaveTextContent('RAD-151KitIn progress@monicaDec 30');
    expect(rows[1]).toHaveTextContent('RAD-158Catalogwaits on RAD-151');
  });

  it('says what it would show when there is nothing', async () => {
    renderWithProviders(<TicketList tickets={[]} empty="Nothing is late." />);
    expect(await screen.findByText('Nothing is late.')).toBeInTheDocument();
  });
});
