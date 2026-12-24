import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PROJECT } from '../../../../../../../../test/fixtures';
import { mockFetch, renderWithProviders } from '../../../../../../../../test/renderWithProviders';
import { WavesFields } from '.';

const milestone = { name: 'V1', status: 'open', target_date: null, description_md: '' };

describe('WavesFields', () => {
  it('picks a project, one of its milestones and what to show', async () => {
    mockFetch({
      'GET /api/v1/projects': { status: 200, body: { items: [PROJECT] } },
      'GET /api/v1/projects/PA': { status: 200, body: { ...PROJECT, milestones: [milestone] } },
    });
    const onChange = vi.fn();
    const pick = (label: string, value: string) =>
      fireEvent.change(screen.getByRole('combobox', { name: label }), { target: { value } });
    renderWithProviders(
      <WavesFields attrs={{ project: 'PA', milestone: '' }} onChange={onChange} />,
    );
    await screen.findByRole('option', { name: 'V1' });
    pick('Milestone', 'V1');
    expect(onChange).toHaveBeenLastCalledWith({ milestone: 'V1' });
    pick('Show', 'load');
    expect(onChange).toHaveBeenLastCalledWith({ view: 'load' });
    pick('Project', '');
    expect(onChange).toHaveBeenLastCalledWith({ project: '', milestone: '' });
  });
});
