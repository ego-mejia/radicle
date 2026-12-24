import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { BUTTON } from '../UiElementView/testElement';
import { UiCatalog } from '.';

const LIST = 'GET /api/v1/folio/ui-elements';
const START = 'POST /api/v1/folio/spaces/docs/ui-elements/starter';
const CARD = {
  ...BUTTON,
  node: { ...BUTTON.node, id: 'c1', title: 'Tarjeta', slug: 'tarjeta' },
  category: 'containers',
};
const FULL = {
  items: [BUTTON, CARD],
  total: 2,
  categories: [
    { value: 'actions', count: 1 },
    { value: 'containers', count: 1 },
  ],
};
const EMPTY = { items: [], total: 0, categories: [] };

describe('UiCatalog', () => {
  it('shows each element drawn, with its category, and filters by it', async () => {
    const user = userEvent.setup();
    mockFetch({ [LIST]: { status: 200, body: FULL } });
    renderWithProviders(<UiCatalog space="docs" />);
    const button = await screen.findByRole('link', { name: /Botón/ });
    expect(button).toHaveAttribute('href', '/folio/p/b1-boton');
    // The sample takes no focus and no name of its own: the card is the link.
    const frame = button.querySelector('iframe');
    expect(frame).toHaveAttribute('tabindex', '-1');
    expect(frame?.closest('figure')).toHaveAttribute('aria-hidden', 'true');

    const chips = screen.getByRole('group', { name: 'Filter by category' });
    await user.click(within(chips).getByRole('button', { name: /Containers/ }));
    expect(screen.queryByRole('link', { name: /Botón/ })).toBeNull();
    expect(screen.getByRole('link', { name: /Tarjeta/ })).toBeInTheDocument();
    await user.click(within(chips).getByRole('button', { name: /All/ }));
    expect(screen.getByRole('link', { name: /Botón/ })).toBeInTheDocument();
  });

  it('starts an empty catalog with the elements of Radicle', async () => {
    const user = userEvent.setup();
    let full = false;
    const calls = mockFetch({
      [LIST]: () => ({ status: 200, body: full ? FULL : EMPTY }),
      [START]: () => {
        full = true;
        return { status: 201, body: [BUTTON.node, CARD.node] };
      },
    });
    renderWithProviders(<UiCatalog space="docs" canStart />);
    await user.click(await screen.findByRole('button', { name: "Start with Radicle's elements" }));
    expect(await screen.findByRole('link', { name: /Botón/ })).toBeInTheDocument();
    expect(screen.getByText('2 elements published')).toBeInTheDocument();
    expect(calls.find((c) => c.path.endsWith('/starter'))?.body).toEqual({ language: 'en' });
  });

  it('says why it could not start, and offers nothing to who cannot write', async () => {
    const user = userEvent.setup();
    mockFetch({
      [LIST]: { status: 200, body: EMPTY },
      [START]: { status: 403, body: { status: 403, detail: 'You can only read this space.' } },
    });
    const { unmount } = renderWithProviders(<UiCatalog space="docs" canStart />);
    await user.click(await screen.findByRole('button', { name: "Start with Radicle's elements" }));
    expect(await screen.findByText('You can only read this space.')).toBeInTheDocument();
    unmount();
    renderWithProviders(<UiCatalog space="docs" />);
    expect(await screen.findByText('No elements yet')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('searches on the server and says when nothing matches', async () => {
    const calls = mockFetch({ [LIST]: { status: 200, body: EMPTY } });
    renderWithProviders(<UiCatalog space="docs" q=" modal " canStart />);
    expect(await screen.findByText('No element matches “modal”')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    await waitFor(() => expect(calls[0]?.path).toContain('q=modal'));
  });
});
