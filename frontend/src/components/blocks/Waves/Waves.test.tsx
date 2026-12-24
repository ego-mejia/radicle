import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import type { Wave } from '../types';
import { Waves } from '.';

const waves: Wave[] = [
  {
    label: 'Wave 1',
    detail: '20 min (up to 45)',
    tickets: [{ key: 'WEB-1', title: 'Export', state: 'done', size: 8, size_label: '8 h' }],
  },
  {
    label: 'Wave 2',
    current: true,
    tickets: [
      { key: 'WEB-2', title: 'Import', size: 4, warning: 'Waits for WEB-3' },
      { key: 'WEB-3', title: 'Format', state: 'in_progress' },
    ],
  },
];

describe('Waves', () => {
  it('draws a column per wave with its progress and its tickets', async () => {
    renderWithProviders(<Waves waves={waves} />);
    const list = await screen.findByRole('list', { name: 'Waves' });
    const columns = [...list.children] as [HTMLElement, HTMLElement];
    expect(columns).toHaveLength(2);
    expect(columns[0]).toHaveTextContent('20 min (up to 45)');
    expect(within(columns[0]).getByRole('progressbar', { name: '1 of 1 done' })).toHaveAttribute(
      'aria-valuenow',
      '1',
    );
    expect(columns[1]).toHaveAttribute('aria-current', 'step');
    expect(columns[1]).toHaveTextContent('Waits for WEB-3');
  });

  it('measures each bar against the largest ticket', async () => {
    const { container } = renderWithProviders(<Waves waves={waves} />);
    await screen.findByText('Import');
    const widths = [...container.querySelectorAll('[data-state] [style]')].map(
      (el) => (el as HTMLElement).style.width,
    );
    expect(widths).toEqual(['100%', '50%']);
  });
});
