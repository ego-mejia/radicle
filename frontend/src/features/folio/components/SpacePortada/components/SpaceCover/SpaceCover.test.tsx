import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { FolioSpace } from '../../../../../../services/api/folio';
import { mockFetch, renderWithProviders } from '../../../../../../test/renderWithProviders';
import { SpaceCover } from '.';

const SPACE = { key: 'eng', cover: null, permissions: ['view', 'admin'] } as unknown as FolioSpace;

describe('SpaceCover', () => {
  it('opens the picker and saves the choice on the space', async () => {
    const sent: unknown[] = [];
    mockFetch({
      'GET /api/v1/folio/covers': {
        status: 200,
        body: { presets: [{ key: 'color-lime', kind: 'color' }], unsplash: false },
      },
      'PATCH /api/v1/folio/spaces/eng': (_req, body) => {
        sent.push(body);
        return { status: 200, body: SPACE };
      },
    });
    renderWithProviders(<SpaceCover space={SPACE} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Add cover' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Lime' }));
    await waitFor(() => expect(sent).toEqual([{ cover: { preset: 'color-lime' } }]));
  });
});
