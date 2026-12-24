import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { BlockView } from '.';
import type { Block } from '../types';

describe('BlockView', () => {
  it('renders each block from its data, with its title', async () => {
    const blocks: Block[] = [
      { type: 'tiles', title: 'This week', items: [{ label: 'Closed', value: 7 }] },
      { type: 'bars', title: 'By day', x: ['Mon'], series: [{ name: 'Closed', values: [3] }] },
      { type: 'stepper', steps: [{ label: 'Draft', status: 'done' }] },
      { type: 'note', tone: 'ok', text: 'All on time.' },
    ];
    renderWithProviders(
      <>
        {blocks.map((b, i) => (
          <BlockView key={i} block={b} />
        ))}
      </>,
    );
    expect(await screen.findByRole('heading', { name: 'This week' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Figures' })).toHaveTextContent('Closed7');
    expect(await screen.findByRole('img', { name: 'By day' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Steps' })).toHaveTextContent('Draft');
    expect(screen.getByRole('note')).toHaveTextContent('All on time.');
  });

  it('passes a confirm answer on, inside tabs too', async () => {
    const onConfirm = vi.fn();
    const ask = { type: 'confirm' as const, ask: 'Save it?', action: 'save_view' };
    renderWithProviders(
      <BlockView
        block={{ type: 'tabs', tabs: [{ label: 'Save', blocks: [ask] }] }}
        onConfirm={onConfirm}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Yes' }));
    expect(onConfirm).toHaveBeenCalledWith(ask, true);
  });
});
