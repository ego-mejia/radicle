import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PROJECT } from '../../../../test/fixtures';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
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
    renderWithProviders(<RepoList project={project} editable={false} />);
    expect(await screen.findByRole('heading', { name: 'PA context' })).toBeInTheDocument();
    const row = screen.getByRole('button', { name: /radicle/ });
    expect(row).toHaveTextContent('main · Backend and web app');
    fireEvent.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('https://github.com/example/radicle')).toBeInTheDocument();
    expect(screen.getByText('docs/progress.md')).toBeInTheDocument();
    expect(screen.getByText('Not set')).toBeInTheDocument();
    // Viewers and members only read it.
    expect(screen.queryByRole('button', { name: 'Edit radicle' })).toBeNull();
    expect(screen.queryByRole('button', { name: '+ Link a repo' })).toBeNull();
  });

  it('leads to GitHub for a repo that lives there', async () => {
    mockFetch({
      'GET /api/v1/projects/PA/github': {
        status: 200,
        body: {
          host: 'github.com',
          webhooks: false,
          repos: [{ name: 'radicle', full_name: 'example/radicle', connection: null }],
        },
      },
    });
    renderWithProviders(<RepoList project={project} editable={false} />);
    fireEvent.click(await screen.findByRole('button', { name: /radicle/ }));
    const link = await screen.findByRole('link', { name: 'Connect to GitHub' });
    expect(link).toHaveAttribute('href', '/p/PA/github');
  });

  it('says when nothing is linked', async () => {
    renderWithProviders(<RepoList project={{ ...PROJECT, repos: [] }} editable />);
    expect(await screen.findByText(/No repos linked yet/)).toBeInTheDocument();
  });

  it('links a repo and unlinks one after confirming', async () => {
    const calls = mockFetch({
      'POST /api/v1/projects/PA/repos': { status: 201, body: { ...REPO, name: 'docs' } },
      'DELETE /api/v1/projects/PA/repos/radicle': { status: 204, body: undefined },
    });
    renderWithProviders(<RepoList project={project} editable />);
    fireEvent.click(await screen.findByRole('button', { name: '+ Link a repo' }));
    fireEvent.change(screen.getByLabelText('Repo URL'), {
      target: { value: 'https://github.com/example/docs' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Link' }));
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Link a repo' })).toBeNull());
    expect(calls[0]).toMatchObject({
      method: 'POST',
      body: { name: 'docs', reads: ['CLAUDE.md'] },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove radicle' }));
    expect(await screen.findByText(/agents stop reading it/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
  });

  it('keeps the form open when the server refuses the repo', async () => {
    const detail = 'Remove the user or token from the URL.';
    mockFetch({
      'POST /api/v1/projects/PA/repos': {
        status: 422,
        body: { status: 422, detail, errors: [{ field: 'url', message: 'has credentials' }] },
      },
    });
    renderWithProviders(<RepoList project={project} editable />);
    fireEvent.click(await screen.findByRole('button', { name: '+ Link a repo' }));
    fireEvent.change(screen.getByLabelText('Repo URL'), {
      target: { value: 'https://me:tok@github.com/example/docs' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Link' }));
    expect(await screen.findByText(new RegExp(detail))).toBeInTheDocument();
    expect(screen.getByRole('form', { name: 'Link a repo' })).toBeInTheDocument();
  });
});
