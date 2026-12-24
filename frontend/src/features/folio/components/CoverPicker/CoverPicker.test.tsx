import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { FolioCover } from '../../../../services/api/folioCovers';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { CoverPicker } from '.';

const pickFiles = vi.hoisted(() => vi.fn());
vi.mock('../../hooks/pickFiles', () => ({ pickFiles }));

const OPTIONS = {
  presets: [
    { key: 'color-lime', kind: 'color' },
    { key: 'gradient-sea', kind: 'gradient' },
    { key: 'gallery-hills', kind: 'gallery' },
  ],
  unsplash: true,
};
const PHOTO = {
  id: 'aa1',
  description: 'Mountains at dawn',
  thumb_url: 'https://images.unsplash.com/photo-aa1?w=400',
  color: '#26402A',
  author: 'Mónica Ruiz',
  author_url: 'https://unsplash.com/@monica?utm_source=radicle&utm_medium=referral',
};
const LIME: FolioCover = {
  kind: 'preset',
  preset: 'color-lime',
  url: null,
  color: null,
  description: null,
  credit: null,
};

function open(props: Partial<Parameters<typeof CoverPicker>[0]> = {}, options = OPTIONS) {
  mockFetch({
    'GET /api/v1/folio/covers': { status: 200, body: options },
    'GET /api/v1/folio/covers/unsplash': (req) =>
      new URL(req.url).searchParams.get('q') === 'mountains'
        ? { status: 200, body: { items: [PHOTO] } }
        : { status: 502, body: { status: 502, detail: 'Unsplash did not answer', errors: [] } },
  });
  const onChoose = vi.fn().mockResolvedValue(undefined);
  const upload = vi.fn().mockResolvedValue({ id: 'as1' });
  renderWithProviders(
    <CoverPicker
      onOpenChange={vi.fn()}
      current={null}
      onChoose={onChoose}
      upload={upload}
      {...props}
    />,
  );
  return { onChoose, upload };
}

describe('CoverPicker', () => {
  it('chooses a color, a gradient or an image of the gallery', async () => {
    const { onChoose } = open();
    await userEvent.click(await screen.findByRole('button', { name: 'Lime' }));
    expect(onChoose).toHaveBeenLastCalledWith({ preset: 'color-lime' });
    await userEvent.click(screen.getByRole('tab', { name: 'Gradients' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sea' }));
    expect(onChoose).toHaveBeenLastCalledWith({ preset: 'gradient-sea' });
    await userEvent.click(screen.getByRole('tab', { name: 'Gallery' }));
    await userEvent.click(screen.getByRole('button', { name: 'Hills' }));
    expect(onChoose).toHaveBeenLastCalledWith({ preset: 'gallery-hills' });
  });

  it('marks the current cover and removes it', async () => {
    const { onChoose } = open({ current: LIME });
    expect(await screen.findByRole('button', { name: 'Lime' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Remove cover' }));
    expect(onChoose).toHaveBeenLastCalledWith(null);
  });

  it('uploads your own image, then chooses it', async () => {
    const file = new File(['x'], 'cover.png', { type: 'image/png' });
    pickFiles.mockResolvedValue([file]);
    const { onChoose, upload } = open();
    await userEvent.click(await screen.findByRole('tab', { name: 'Upload' }));
    await userEvent.click(screen.getByRole('button', { name: /Drop an image here/ }));
    await waitFor(() => expect(onChoose).toHaveBeenCalledWith({ asset_id: 'as1' }));
    expect(upload).toHaveBeenCalledWith(file);
  });

  it('searches Unsplash, credits the author and says when it fails', async () => {
    const { onChoose } = open();
    await userEvent.click(await screen.findByRole('tab', { name: 'Unsplash' }));
    const box = screen.getByRole('textbox', { name: 'Search Unsplash photos' });
    await userEvent.type(box, 'mountains{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: 'Mountains at dawn' }));
    expect(onChoose).toHaveBeenLastCalledWith({ unsplash_id: 'aa1' });
    expect(screen.getByRole('link', { name: 'Mónica Ruiz' })).toHaveAttribute(
      'href',
      PHOTO.author_url,
    );
    await userEvent.type(box, 'x{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Unsplash did not answer');
  });

  it('has no Unsplash tab while it is off, and shows why a choice was refused', async () => {
    const onChoose = vi.fn().mockRejectedValue(new Error('no'));
    open({ onChoose }, { ...OPTIONS, unsplash: false });
    await userEvent.click(await screen.findByRole('button', { name: 'Lime' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Unsplash' })).not.toBeInTheDocument();
  });
});
