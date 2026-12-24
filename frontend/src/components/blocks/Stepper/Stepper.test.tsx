import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { Stepper } from '.';

describe('Stepper', () => {
  it('marks each step and the one in progress', async () => {
    const steps = [
      { label: 'Draft', status: 'done' as const },
      { label: 'Review', status: 'current' as const, detail: 'Mónica reads it' },
      { label: 'Ship', status: 'blocked' as const },
    ];
    renderWithProviders(<Stepper steps={steps} />);
    const items = within(await screen.findByRole('list', { name: 'Steps' })).getAllByRole(
      'listitem',
    );
    expect(items[0]).toHaveTextContent('✓DraftDone');
    expect(items[1]).toHaveAttribute('aria-current', 'step');
    expect(items[1]).toHaveTextContent('2ReviewIn progressMónica reads it');
    expect(items[2]).toHaveTextContent('3ShipBlocked');
  });
});
