import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import { AskTour } from '.';

it('turns what you want to learn into a prompt for your Claude', async () => {
  const user = userEvent.setup();
  renderWithProviders(<AskTour />);
  const box = await screen.findByRole('textbox', { name: 'Ask your Claude for a tour' });
  const copy = screen.getByRole('button', { name: 'Copy prompt' });
  expect(copy).toBeDisabled();
  await user.type(box, 'Close a sprint & "start" the next');
  const write = vi.spyOn(navigator.clipboard, 'writeText');
  await user.click(copy);
  expect(write.mock.calls[0]?.[0]).toContain('a tour of this: Close a sprint & "start" the next');
  expect(write.mock.calls[0]?.[0]).toContain('create_tour');
  expect(await screen.findByText('Copied. Paste it in your Claude.')).toBeInTheDocument();
  expect(box).toHaveValue('');
});
