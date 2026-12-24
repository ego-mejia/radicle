import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { FolioCover } from '../../../../services/api/folioCovers';
import { COVER_COLORS } from '../../../../styles/theme';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import { CoverArt } from '.';
import { GALLERY, presetBackground } from './catalog';

const none = { url: null, color: null, description: null, credit: null };
const preset = (key: string): FolioCover => ({ ...none, kind: 'preset', preset: key });

const PHOTO: FolioCover = {
  kind: 'unsplash',
  preset: null,
  url: 'https://images.unsplash.com/photo-aa1?w=1920',
  color: '#26402A',
  description: 'Montañas al amanecer',
  credit: {
    author: 'Mónica Ruiz',
    author_url: 'https://unsplash.com/@monica?utm_source=radicle&utm_medium=referral',
    photo_url: 'https://unsplash.com/photos/aa1?utm_source=radicle&utm_medium=referral',
    source_url: 'https://unsplash.com/?utm_source=radicle&utm_medium=referral',
  },
};

describe('CoverArt', () => {
  it('draws colors and gradients from the palette, and nothing for unknown keys', () => {
    expect(presetBackground('color-teal')).toBe(COVER_COLORS.teal);
    expect(presetBackground('gradient-sea')).toContain(COVER_COLORS.sky);
    expect(presetBackground('color-plaid')).toBeNull();
    expect(presetBackground('gallery-hills')).toBeNull();
  });

  it.each(GALLERY)('draws the gallery image %s', async (name) => {
    const { container } = renderWithProviders(<CoverArt cover={preset(`gallery-${name}`)} />);
    await waitFor(() => expect(container.querySelector('svg rect, svg path')).not.toBeNull());
  });

  it('shows an Unsplash photo from Unsplash and credits its author', async () => {
    const { container } = renderWithProviders(<CoverArt cover={PHOTO} />);
    expect(await screen.findByRole('link', { name: 'Mónica Ruiz' })).toHaveAttribute(
      'href',
      PHOTO.credit?.author_url,
    );
    expect(screen.getByRole('link', { name: 'Unsplash' })).toHaveAttribute(
      'href',
      PHOTO.credit?.source_url,
    );
    expect(container.querySelector('img')).toHaveAttribute('src', PHOTO.url);
  });

  it('credits as text inside a card, and leaves it out of small previews', async () => {
    const { container, unmount } = renderWithProviders(<CoverArt cover={PHOTO} credit="text" />);
    expect(await screen.findByText(/Mónica Ruiz/)).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    unmount();
    renderWithProviders(<CoverArt cover={PHOTO} credit={false} />);
    await waitFor(() => expect(container.querySelector('img')).toBeNull());
    expect(screen.queryByText(/Mónica Ruiz/)).not.toBeInTheDocument();
  });
});
