import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import type { Project } from '../../../../services/api/types';
import { projectTones } from '../../lib/projects';
import { ProjectPicker } from '.';

const project = (key: string, name: string) =>
  ({ key, name, role: 'member', archived: false }) as Project;
const PROJECTS = [project('RAD', 'Radicle'), project('VG', 'VitaeGap')];
const TONES = projectTones(['RAD', 'VG']);

describe('ProjectPicker', () => {
  it('starts on Todos and picks one project from there', async () => {
    const onChange = vi.fn();
    renderWithProviders(
      <ProjectPicker projects={PROJECTS} selected={[]} tones={TONES} onChange={onChange} />,
    );
    expect(await screen.findByRole('button', { name: 'All' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: /VG VitaeGap/ }));
    expect(onChange).toHaveBeenCalledWith('VG');
  });

  it('choosing every project, or All, goes back to Todos', async () => {
    const onChange = vi.fn();
    renderWithProviders(
      <ProjectPicker projects={PROJECTS} selected={['RAD']} tones={TONES} onChange={onChange} />,
    );
    const rad = await screen.findByRole('button', { name: /RAD Radicle/ });
    expect(rad).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: /VG VitaeGap/ }));
    expect(onChange).toHaveBeenLastCalledWith(undefined);
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });
});
