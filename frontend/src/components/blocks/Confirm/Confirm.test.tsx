import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { Confirm } from '.';

describe('Confirm', () => {
  it('answers once and says what happened', async () => {
    const onAnswer = vi.fn();
    renderWithProviders(<Confirm ask="Save this view?" yes="Save" onAnswer={onAnswer} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Save' }));
    expect(onAnswer).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('Confirmed.')).toHaveAttribute('role', 'status');
  });

  it('does nothing when the reader says no', async () => {
    const onAnswer = vi.fn();
    renderWithProviders(<Confirm ask="Save this view?" onAnswer={onAnswer} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    expect(onAnswer).toHaveBeenCalledWith(false);
    expect(screen.getByText('Nothing was changed.')).toHaveAttribute('role', 'status');
  });
});
