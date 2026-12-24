import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { darkTheme } from '../../../../styles/theme';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import { b, doc, p, t } from '../DocContent/testDoc';
import { BUTTON } from './testElement';
import { UiElementView } from '.';

const last = (post: { mock: { calls: unknown[][] } }) =>
  post.mock.calls.at(-1)?.[0] as { mode: string; state?: string; tokens: Record<string, string> };

describe('UiElementView', () => {
  it('draws the element by day and by night, and in the states its CSS has', async () => {
    const user = userEvent.setup();
    renderWithProviders(<UiElementView element={BUTTON} />);
    const frame = (await screen.findByTitle('Un botón lima')) as HTMLIFrameElement;
    const post = vi.spyOn(frame.contentWindow as Window, 'postMessage');
    const mode = screen.getByRole('group', { name: 'Day or night' });
    expect(within(mode).getByRole('button', { name: 'Day' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(within(mode).getByRole('button', { name: 'Night' }));
    expect(last(post)).toMatchObject({ mode: 'dark' });
    expect(last(post).tokens['--rdc-text']).toBe(darkTheme.color.text);

    const states = screen.getByRole('group', { name: 'State' });
    // A state without a translation shows as the CSS calls it.
    expect(
      within(states)
        .getAllByRole('button')
        .map((x) => x.textContent),
    ).toEqual(['Normal', 'Hover', 'arrastrando']);
    await user.click(within(states).getByRole('button', { name: 'Hover' }));
    expect(last(post).state).toBe('hover');
    await user.click(within(states).getByRole('button', { name: 'Normal' }));
    expect(last(post).state).toBeUndefined();
  });

  it('copies the code', async () => {
    const user = userEvent.setup();
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    renderWithProviders(<UiElementView element={BUTTON} />);
    const code = await screen.findByRole('region', { name: 'Code' });
    await user.click(within(code).getByRole('button', { name: 'Copy' }));
    expect(write).toHaveBeenCalledWith('<Button>Guardar</Button>');
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });

  it('shows the rest of the page, and leaves out what the element does not have', async () => {
    const notes = doc(b('heading', { level: 2 }, t('Historia')), p(t('Cambió en 2026.')));
    renderWithProviders(
      <UiElementView
        element={{ ...BUTTON, notes: notes as never, states: [], variants: [], code: [] }}
      />,
    );
    expect(await screen.findByText('Cambió en 2026.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'State' })).toBeNull();
    expect(screen.queryByText('Variants')).toBeNull();
    expect(screen.queryByText('Code')).toBeNull();
  });
});
