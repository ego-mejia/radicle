import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { Pipeline } from '.';

describe('Pipeline', () => {
  it('goes from the input through each step to the output', async () => {
    renderWithProviders(
      <Pipeline
        input="Inbox"
        steps={[{ label: 'Score', detail: 'Lupa' }, { label: 'Triage' }]}
        output="Ticket"
      />,
    );
    const parts = within(await screen.findByRole('list', { name: 'Pipeline' })).getAllByRole(
      'listitem',
    );
    expect(parts.map((p) => p.textContent)).toEqual([
      'InputInbox',
      '1ScoreLupa',
      '2Triage',
      'OutputTicket',
    ]);
  });
});
