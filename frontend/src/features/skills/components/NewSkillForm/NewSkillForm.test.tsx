import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { NewSkillForm } from '.';

describe('NewSkillForm', () => {
  it('creates a draft with a SKILL.md from the name and description', async () => {
    const calls = mockFetch({
      'GET /api/v1/projects': {
        status: 200,
        body: { items: [{ key: 'MONI', name: 'Proyecto de Mónica' }] },
      },
      'POST /api/v1/skills': { status: 201, body: { slug: 'importar-de-linear' } },
    });
    renderWithProviders(<NewSkillForm onClose={vi.fn()} />);
    await userEvent.type(await screen.findByLabelText('Name'), 'Importar de Linear');
    expect(screen.getByText('importar-de-linear/')).toBeInTheDocument();
    await userEvent.type(
      screen.getByLabelText('What it does and when to use it'),
      'Reads the Linear export',
    );
    await userEvent.selectOptions(
      screen.getByLabelText('Project'),
      await screen.findByRole('option', { name: /MONI/ }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }));
    const post = calls.find((c) => c.method === 'POST');
    expect(post?.body).toMatchObject({
      slug: 'importar-de-linear',
      project: 'MONI',
      when_to_use: 'Reads the Linear export',
    });
    const md = (post?.body as { files: { content: string }[] }).files[0]!.content;
    expect(md).toContain('description: Reads the Linear export');
  });

  it('shows why the server refused it', async () => {
    mockFetch({
      'GET /api/v1/projects': { status: 200, body: { items: [] } },
      'POST /api/v1/skills': {
        status: 409,
        body: { type: 'x/duplicate_skill', title: 'There is already a skill import-jira.' },
      },
    });
    renderWithProviders(<NewSkillForm onClose={vi.fn()} />);
    await userEvent.type(await screen.findByLabelText('Name'), 'Import Jira');
    await userEvent.click(screen.getByRole('button', { name: 'Create draft' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
