import { act, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { BundleDrop } from '.';

const HINT = 'Drop the .radicle file to import it';

/** jsdom has no DataTransfer: a drag event with just what BundleDrop reads. */
function drag(type: string, files: File[], prevented = false): Event {
  const e = new Event(type, { bubbles: true, cancelable: true });
  const items = files.map((f) => ({ kind: 'file', type: f.type }));
  Object.defineProperty(e, 'dataTransfer', { value: { types: ['Files'], files, items } });
  if (prevented) e.preventDefault();
  act(() => void window.dispatchEvent(e));
  return e;
}

/** The router renders after a tick: wait until the listeners are on. */
async function mount() {
  renderWithProviders(
    <>
      <p>Agents</p>
      <BundleDrop />
    </>,
  );
  await screen.findByText('Agents');
}

describe('BundleDrop', () => {
  it('opens the import of a .radicle file dropped anywhere', async () => {
    const calls = mockFetch({
      'POST /api/v1/bundles/preview': {
        status: 422,
        body: { status: 422, detail: 'The file has no manifest.json.', errors: [] },
      },
    });
    await mount();
    const file = new File(['PK'], 'rayo.radicle');
    drag('dragenter', [file]);
    expect(await screen.findByText(HINT)).toBeInTheDocument();
    const drop = drag('drop', [file]);
    expect(drop.defaultPrevented).toBe(true);
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    expect(await screen.findByRole('dialog', { name: 'Import rayo.radicle' })).toBeInTheDocument();
    expect(calls.map((c) => c.path)).toEqual(['/api/v1/bundles/preview']);
  });

  it('leaves images and drops another zone took alone', async () => {
    const calls = mockFetch({});
    await mount();
    const image = new File(['x'], 'shot.png', { type: 'image/png' });
    drag('dragenter', [image]);
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
    drag('drop', [image]);
    drag('drop', [new File(['PK'], 'rayo.radicle')], true);
    await act(async () => {});
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(calls).toEqual([]);
  });
});
