import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { BUTTON } from '../UiElementView/testElement';
import { NewElementDialog } from '.';

const CREATE = 'POST /api/v1/folio/spaces/docs/ui-elements';

describe('NewElementDialog', () => {
  it('makes the draft and closes', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const calls = mockFetch({
      [CREATE]: { status: 201, body: { node: BUTTON.node, missing: ['preview', 'code'] } },
    });
    renderWithProviders(<NewElementDialog space="docs" onClose={onClose} />);
    const create = await screen.findByRole('button', { name: 'Create' });
    expect(create).toBeDisabled();
    await user.type(screen.getByLabelText('Name'), ' Botón ');
    await user.selectOptions(screen.getByLabelText('Category'), 'Actions');
    await user.click(create);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      title: 'Botón',
      category: 'actions',
      description: null,
      language: 'en',
    });
  });

  it('stays open and says what failed', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    mockFetch({
      [CREATE]: { status: 403, body: { status: 403, detail: 'You can only read this space.' } },
    });
    renderWithProviders(<NewElementDialog space="docs" onClose={onClose} />);
    await user.type(await screen.findByLabelText('Name'), 'Botón{Enter}');
    expect(await screen.findByText('You can only read this space.')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});
