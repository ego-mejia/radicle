import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import { PROJECT_COLOR_NAMES } from '../../../../styles/theme';
import { ProjectColorPicker } from '.';

describe('ProjectColorPicker', () => {
  it('shows every color by name, with the current one checked', async () => {
    const onChange = vi.fn();
    renderWithProviders(<ProjectColorPicker projectKey="WEB" value="blue" onChange={onChange} />);
    expect(await screen.findByRole('group', { name: 'Color' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(PROJECT_COLOR_NAMES.length);
    expect(screen.getByRole('radio', { name: 'Blue' })).toBeChecked();
    expect(screen.getByText('WEB')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Orange' }));
    expect(onChange).toHaveBeenCalledWith('orange');
  });

  it('is only for looking when you cannot change it', async () => {
    renderWithProviders(
      <ProjectColorPicker projectKey="WEB" value="blue" onChange={vi.fn()} disabled />,
    );
    expect(await screen.findByRole('radio', { name: 'Orange' })).toBeDisabled();
  });
});
