import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { Assistant } from '../../../assistant/components/Assistant';
import { setTour } from '../../../assistant/lib/open';
import { HelpView } from '.';

const step = (target: string, text: string) => ({ target, action: 'point', page: null, text });
const card = (key: string, title: string, seen: boolean, ...tour: object[]) => ({
  key,
  title,
  what: `What ${title} is`,
  how: `How ${title} is used`,
  seen,
  tour,
});
const seen = new Set<string>();
const calls = () => {
  const items = () => [
    card('board', 'Board', seen.has('board'), step('a', 'Columns'), step('b', 'Cards')),
    card('docs', 'Docs', true, step('a', 'Spaces')),
  ];
  return mockFetch({
    'GET /api/v1/assistant/tours': { status: 200, body: { items: [] } },
    'GET /api/v1/assistant/features': () => ({ status: 200, body: { items: items() } }),
    'PUT /api/v1/assistant/features/board/seen': () => {
      seen.add('board');
      return { status: 204, body: undefined };
    },
  });
};
const page = () =>
  renderWithProviders(
    <>
      <HelpView />
      <Assistant />
    </>,
  );
const ask = async () =>
  within(await screen.findByRole('article', { name: 'Board' })).getByRole('button', {
    name: 'Ask Radi for help',
  });

afterEach(() => {
  seen.clear();
  setTour(null);
  vi.restoreAllMocks();
});

it('says what each feature is, how it is used and what you have seen', async () => {
  calls();
  page();
  const board = await screen.findByRole('article', { name: 'Board' });
  expect(board).toHaveTextContent('What Board is');
  expect(board).toHaveTextContent('How it is used: How Board is used');
  expect(within(board).queryByText('Seen')).toBeNull();
  const docs = screen.getByRole('article', { name: 'Docs' });
  expect(within(docs).getByText('Seen')).toBeInTheDocument();
  expect(within(docs).getByRole('button', { name: 'See it again' })).toBeInTheDocument();
  expect(screen.getByRole('progressbar', { name: '1 of 2 seen' })).toBeInTheDocument();
});

it('plays the tour of a feature, and finishing it marks the card', async () => {
  calls();
  page();
  fireEvent.click(await ask());
  const tour = await screen.findByRole('dialog', { name: "Radi's tour" });
  expect(tour).toHaveTextContent('Step 1 of 2');
  fireEvent.click(within(tour).getByRole('button', { name: 'Next' }));
  fireEvent.click(await within(tour).findByRole('button', { name: 'Done' }));
  expect(await screen.findByText('2 of 2 seen')).toBeInTheDocument();
  expect(screen.getByText('Done. It is marked as seen in Help.')).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('goes on where it was when the page shell changes, as from the app to Docs', async () => {
  calls();
  const first = page();
  fireEvent.click(await ask());
  fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
  first.unmount();
  page();
  const tour = await screen.findByRole('dialog', { name: "Radi's tour" });
  expect(tour).toHaveTextContent('Step 2 of 2');
});

it('leaves the card as it was when you stop halfway', async () => {
  calls();
  page();
  fireEvent.click(await ask());
  await screen.findByRole('dialog', { name: "Radi's tour" });
  fireEvent.keyDown(window, { key: 'Escape' });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(seen.size).toBe(0);
});
