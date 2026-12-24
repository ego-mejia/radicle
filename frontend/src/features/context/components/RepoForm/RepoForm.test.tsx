import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ThemeModeProvider } from '../../../../contexts/ThemeModeContext';
import { RepoForm } from '.';
import { nameFromUrl } from './nameFromUrl';

const REPO = {
  name: 'app',
  url: 'https://github.com/example/app',
  default_branch: 'main',
  local_path: '~/code/app',
  note: 'Web app',
  reads: ['CLAUDE.md'],
  position: 0,
};

function renderForm(props: Partial<React.ComponentProps<typeof RepoForm>> = {}) {
  const onSave = vi.fn();
  render(
    <ThemeModeProvider>
      <RepoForm onSave={onSave} onCancel={() => {}} {...props} />
    </ThemeModeProvider>,
  );
  return onSave;
}

describe('RepoForm', () => {
  it('names the repo after its URL', () => {
    expect(nameFromUrl('git@github.com:example/docs.git')).toBe('docs');
    expect(nameFromUrl('https://github.com/example/app/')).toBe('app');
  });

  it('links a repo with the files to read, one per line', () => {
    const onSave = renderForm();
    expect(screen.getByRole('button', { name: 'Link' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Repo URL'), {
      target: { value: ' git@github.com:example/docs.git ' },
    });
    fireEvent.change(screen.getByLabelText('Files to read first'), {
      target: { value: 'CLAUDE.md\n\n docs/architecture.md ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Link' }));
    expect(onSave).toHaveBeenCalledWith({
      name: 'docs',
      url: 'git@github.com:example/docs.git',
      default_branch: 'main',
      local_path: null,
      note: '',
      reads: ['CLAUDE.md', 'docs/architecture.md'],
    });
  });

  it('edits a linked repo and clears its local path', () => {
    const onSave = renderForm({ repo: REPO });
    expect(screen.getByRole('form', { name: 'Edit app' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Local path'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Base branch'), { target: { value: 'develop' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith({
      name: 'app',
      url: 'https://github.com/example/app',
      default_branch: 'develop',
      local_path: null,
      note: 'Web app',
      reads: ['CLAUDE.md'],
    });
  });
});
