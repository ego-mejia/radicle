import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import type { VisualCard } from '../types';
import { Visuals } from '.';
import { VisualsContext, type VisualsHost } from './host';

const items: VisualCard[] = [
  {
    id: 'p1.aa',
    title: 'Card payment',
    description: 'From the cart to the bank and back.',
    kind: 'diagram',
    page: 'How we charge',
    url: 'http://radicle.test/folio/p/p1',
    similarity: 0.914,
  },
  { id: 'p2.bb', title: 'Sales by month', kind: 'chart' },
];
const show = (host: VisualsHost = {}) =>
  renderWithProviders(
    <VisualsContext.Provider value={host}>
      <Visuals items={items} />
    </VisualsContext.Provider>,
  );

describe('Visuals', () => {
  it('says what each one shows, its kind, how close it is and where it lives', async () => {
    show();
    const row = await screen.findByRole('list', { name: 'Visuals' });
    const [first, second] = within(row).getAllByRole('listitem');
    expect(first).toHaveTextContent('From the cart to the bank and back.');
    expect(first).toHaveTextContent('Diagram0.91 alike');
    expect(within(first!).getByRole('link', { name: 'How we charge' })).toHaveAttribute(
      'href',
      'http://radicle.test/folio/p/p1',
    );
    expect(second).toHaveTextContent('Chart');
    expect(within(second!).queryByRole('link')).not.toBeInTheDocument();
    // Nowhere to send the answer: nothing to press.
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('draws them and takes the answer where the place allows it', async () => {
    const onPick = vi.fn();
    const onOpen = vi.fn();
    show({ draw: (v) => <i>{`drawing of ${v.title}`}</i>, onPick, onOpen, picked: 'p2.bb' });
    expect(await screen.findByText('drawing of Card payment')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sales by month' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Card payment' }));
    expect(onPick).toHaveBeenCalledWith(items[0]);
    await userEvent.click(screen.getByRole('button', { name: 'None of these' }));
    expect(onPick).toHaveBeenLastCalledWith(null);
    await userEvent.click(screen.getByRole('link', { name: 'How we charge' }));
    expect(onOpen).toHaveBeenCalledWith('http://radicle.test/folio/p/p1');
  });
});
