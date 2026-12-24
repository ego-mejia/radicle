import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { FoundVisual } from '../../../../services/api/folioVisuals';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { VisualGallery } from '.';

vi.mock('../Diagram', () => ({ Diagram: ({ source }: { source: string }) => <i>{source}</i> }));

const visual = (id: string, more: Partial<FoundVisual>): FoundVisual => ({
  id,
  kind: 'diagram',
  title: 'Card payment',
  description: 'From the cart to the bank and back.',
  tags: ['payments'],
  project: 'PA',
  space: 'docs',
  page_id: 'p1',
  page: 'How we charge',
  url: '/folio/p/p1-how-we-charge#payment',
  author: 'monica',
  published_at: '2026-12-20T10:00:00Z',
  status: 'published',
  similarity: null,
  block: { type: 'diagram', attrs: { source: 'graph LR; Cart-->Bank' } },
  thumbnail: null,
  ...more,
});
const HEAVY = visual('p2.bb', { title: 'Office map', kind: 'image', block: null });

describe('VisualGallery', () => {
  it('draws each visual with what it shows and a link to where it is', async () => {
    const calls = mockFetch({
      'GET /api/v1/folio/visuals/p2.bb': {
        status: 200,
        body: { ...HEAVY, block: { type: 'image', attrs: { assetId: 'a1' } } },
      },
      'GET /api/v1/folio/visuals': {
        status: 200,
        body: {
          items: [visual('p1.aa', { similarity: 0.88 }), HEAVY],
          kinds: [
            { value: 'diagram', count: 1 },
            { value: 'image', count: 1 },
          ],
        },
      },
    });
    const { container } = renderWithProviders(<VisualGallery space="docs" q="paying" />);
    const card = await screen.findByRole('link', { name: /Card payment/ });
    expect(card).toHaveAttribute('href', '/folio/p/p1-how-we-charge#payment');
    expect(card).toHaveTextContent('From the cart to the bank and back.');
    expect(card).toHaveTextContent('Diagram0.88 alikePA · How we charge');
    expect(within(card).getByText('graph LR; Cart-->Bank')).toBeInTheDocument();
    // The list left out the source of the heavy one: it is asked for on its own.
    await vi.waitFor(() =>
      expect(container.querySelector('img')).toHaveAttribute('src', '/api/v1/folio/assets/a1'),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Image 1' }));
    await vi.waitFor(() =>
      expect(calls.map((c) => c.path).filter((p) => p.includes('kind=image'))).toEqual([
        '/api/v1/folio/visuals?space=docs&kind=image&q=paying&limit=48',
      ]),
    );
  });

  it('says what to do when there is none, and when none is like that', async () => {
    mockFetch({ 'GET /api/v1/folio/visuals': { status: 200, body: { items: [], kinds: [] } } });
    renderWithProviders(<VisualGallery space="docs" />);
    expect(await screen.findByText('No visuals yet')).toBeInTheDocument();
    renderWithProviders(<VisualGallery q="a giraffe" />);
    expect(await screen.findByText('No visual matches “a giraffe”')).toBeInTheDocument();
  });

  it('says why it could not load', async () => {
    mockFetch({});
    renderWithProviders(<VisualGallery />);
    expect(await screen.findByText("The visuals couldn't load")).toBeInTheDocument();
  });
});
