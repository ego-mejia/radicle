import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PROJECT } from '../../../../test/fixtures';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import { RepoList } from '.';

const REPO = {
  name: 'radicle',
  url: 'https://github.com/example/radicle',
  default_branch: 'main',
  local_path: null,
  note: 'Backend and web app',
  reads: ['CLAUDE.md', 'docs/progress.md'],
  position: 0,
};
const project = { ...PROJECT, repos: [REPO] };

describe('RepoList', () => {
  it('shows what agents read from each repo', async () => {
    renderWithProviders(<RepoList project={project} />);
    expect(await screen.findByRole('heading', { name: 'PA context' })).toBeInTheDocument();
    const row = screen.getByRole('button', { name: /radicle/ });
    expect(row).toHaveTextContent('main · Backend and web app');
    fireEvent.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('https://github.com/example/radicle')).toBeInTheDocument();
    expect(screen.getByText('docs/progress.md')).toBeInTheDocument();
    expect(screen.getByText('Not set')).toBeInTheDocument();
  });

  it('says when nothing is linked', async () => {
    renderWithProviders(<RepoList project={{ ...PROJECT, repos: [] }} />);
    expect(await screen.findByText(/No repos linked yet/)).toBeInTheDocument();
  });
});
