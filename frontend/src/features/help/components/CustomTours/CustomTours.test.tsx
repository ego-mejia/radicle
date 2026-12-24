import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { Assistant } from '../../../assistant/components/Assistant';
import { setTour } from '../../../assistant/lib/open';
import { CustomTours } from '.';

const step = (text: string) => ({ target: 'a', action: 'point', page: null, text });
const tour = (id: string, title: string, more: object = {}) => ({
  id,
  title,
  description: `About ${title}`,
  steps: [step('First'), step('Second')],
  owner: { handle: 'monica', display_name: 'Mónica', kind: 'human', color: null },
  mine: true,
  shared: false,
  can_change: true,
  updated_at: '2026-12-24T18:00:00Z',
  ...more,
});
const URL = '/api/v1/assistant/tours';
let saved: ReturnType<typeof tour>[];
const page = (play?: string) => {
  const calls = mockFetch({
    [`GET ${URL}`]: () => ({ status: 200, body: { items: saved } }),
    [`PATCH ${URL}/t1`]: (_: unknown, body: unknown) => {
      saved[0] = { ...saved[0]!, ...(body as object) };
      return { status: 200, body: saved[0] };
    },
    [`DELETE ${URL}/t1`]: () => {
      saved = saved.slice(1);
      return { status: 204, body: undefined };
    },
  });
  renderWithProviders(
    <>
      <CustomTours play={play} />
      <Assistant />
    </>,
  );
  return calls;
};
const card = (name: string) => screen.findByRole('article', { name });
const menu = async (name: string) =>
  userEvent.click(within(await card(name)).getByRole('button', { name: `More about ${name}` }));

beforeEach(() => {
  const theirs = { mine: false, shared: true, can_change: false };
  saved = [tour('t1', 'Close a sprint'), tour('t2', 'Approve a plan', theirs)];
});
afterEach(() => {
  setTour(null);
  vi.restoreAllMocks();
});

it('plays a tour someone made, without opening the chat at the end', async () => {
  page();
  const mine = await card('Close a sprint');
  expect(mine).toHaveTextContent('About Close a sprint');
  expect(mine).toHaveTextContent('2 steps' + 'Only you');
  expect(await card('Approve a plan')).toHaveTextContent('Made by Mónica');
  fireEvent.click(within(mine).getByRole('button', { name: 'Ask Radi for help' }));
  const playing = await screen.findByRole('dialog', { name: "Radi's tour" });
  expect(playing).toHaveTextContent('Step 1 of 2');
  fireEvent.click(within(playing).getByRole('button', { name: 'Next' }));
  fireEvent.click(await within(playing).findByRole('button', { name: 'Done' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.queryByText('Done. It is marked as seen in Help.')).toBeNull();
});

it('starts the one its link asks for', async () => {
  page('t2');
  expect(await screen.findByRole('dialog', { name: "Radi's tour" })).toHaveTextContent('First');
});

it('says so when the tour of a link is not there', async () => {
  page('gone');
  expect(await screen.findByText(/That tour doesn't exist/)).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('is shared with everyone and gets a link', async () => {
  // Its own clipboard.
  userEvent.setup();
  const calls = page();
  await menu('Close a sprint');
  expect(screen.queryByRole('menuitem', { name: 'Copy its link' })).toBeNull();
  await userEvent.click(screen.getByRole('menuitem', { name: 'Let everyone see it' }));
  expect(await screen.findByText('Everyone sees it')).toBeInTheDocument();
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ shared: true });
  await menu('Close a sprint');
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Copy its link' }));
  expect(await screen.findByText(/Whoever opens it sees the tour/)).toBeInTheDocument();
});

it('asks before deleting, and only who can change it may', async () => {
  page();
  await menu('Approve a plan');
  expect(screen.getByRole('menuitem', { name: 'Export .radicle' })).toBeInTheDocument();
  expect(screen.queryByRole('menuitem', { name: 'Delete' })).toBeNull();
  await userEvent.keyboard('{Escape}');
  await menu('Close a sprint');
  await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
  const ask = await screen.findByRole('dialog', { name: 'Delete Close a sprint?' });
  await userEvent.click(within(ask).getByRole('button', { name: 'Delete' }));
  await waitFor(() => expect(screen.queryByText('Close a sprint')).toBeNull());
});
