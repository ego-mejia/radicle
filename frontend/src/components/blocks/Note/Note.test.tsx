import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { Note } from '.';

describe('Note', () => {
  it('reads as a note, and a warning as an alert', async () => {
    renderWithProviders(
      <>
        <Note text="Two tickets have no owner." />
        <Note tone="warn" text="Three are late." />
      </>,
    );
    expect(await screen.findByRole('note')).toHaveTextContent('Two tickets have no owner.');
    expect(screen.getByRole('alert')).toHaveTextContent('Three are late.');
  });
});
