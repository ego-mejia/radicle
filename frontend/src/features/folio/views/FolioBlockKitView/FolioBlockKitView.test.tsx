import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { FolioBlockKitView } from '.';

const note = {
  id: 'note',
  group: 'actions',
  description: 'A short remark',
  schema: { properties: { text: { type: 'string' } }, required: ['text'] },
  example: { type: 'note', text: 'Three tickets are late.' },
};

describe('FolioBlockKitView', () => {
  it('shows the kit the server lists, in the reader language', async () => {
    const calls = mockFetch({
      'GET /api/v1/view-blocks': { status: 200, body: { groups: ['actions'], items: [note] } },
    });
    renderWithProviders(<FolioBlockKitView />);
    expect(await screen.findByRole('heading', { name: 'Block kit' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /Note/ }));
    expect(screen.getByRole('region', { name: 'Note' })).toHaveTextContent('Three tickets');
    expect(calls[0]?.path).toBe('/api/v1/view-blocks?lang=en');
  });

  it('offers to retry when the kit does not load', async () => {
    mockFetch({ 'GET /api/v1/view-blocks': { status: 500, body: { title: 'Down' } } });
    renderWithProviders(<FolioBlockKitView />);
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});
