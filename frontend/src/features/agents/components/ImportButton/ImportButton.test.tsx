import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { ImportButton } from '.';

describe('ImportButton', () => {
  it('opens the preview of the .radicle file you pick', async () => {
    const calls = mockFetch({
      'POST /api/v1/bundles/preview': {
        status: 400,
        body: { status: 422, detail: 'This is not a .radicle file.', errors: [] },
      },
    });
    renderWithProviders(<ImportButton />);
    expect(await screen.findByRole('button', { name: 'Import .radicle' })).toBeInTheDocument();
    const input = screen.getByLabelText('Import .radicle');
    expect(input).toHaveAttribute('accept', '.radicle');
    await userEvent.upload(input, new File(['x'], 'notes.radicle'));
    expect(await screen.findByRole('dialog', { name: 'Import notes.radicle' })).toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('This is not a .radicle file.');
    expect(calls.map((c) => c.path)).toContain('/api/v1/bundles/preview');
  });
});
