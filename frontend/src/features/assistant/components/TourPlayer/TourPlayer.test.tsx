import { screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import { TourPlayer } from '.';

const play = (target: string) =>
  renderWithProviders(
    <TourPlayer
      steps={[{ target, action: 'click', page: null, text: 'Here is **Planning**.' }]}
      index={0}
      onIndex={vi.fn()}
      onDone={vi.fn()}
    />,
  );

// jsdom has no layout, so nothing is on screen: as the closed menu of a phone.
it('says the step anyway when it is about the menu and the menu is closed', async () => {
  play('nav.planning');
  await new Promise((r) => setTimeout(r, 1700));
  expect(screen.getByRole('dialog')).toHaveTextContent('Here is Planning.');
});

it('says so when it cannot find the part', async () => {
  play('planning.share');
  await waitFor(
    () => expect(screen.getByRole('dialog')).toHaveTextContent("I can't find this part"),
    {
      timeout: 3000,
    },
  );
});
