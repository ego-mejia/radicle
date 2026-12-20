import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { SkillEditor } from '.';

const FILES = [
  { path: 'SKILL.md', content: '# Import' },
  { path: 'scripts/read.py', content: 'print(1)' },
];

describe('SkillEditor', () => {
  it('edits a file, adds another and saves them as a draft', async () => {
    const calls = mockFetch({
      'POST /api/v1/skills/import-jira/versions': {
        status: 200,
        body: { number: 3, status: 'draft' },
      },
    });
    const onClose = vi.fn();
    renderWithProviders(<SkillEditor slug="import-jira" files={FILES} onClose={onClose} />);
    await userEvent.click(await screen.findByRole('button', { name: 'scripts/read.py' }));
    await userEvent.type(screen.getByLabelText('scripts/read.py'), '\nprint(2)');
    await userEvent.type(screen.getByLabelText('New file path'), 'tests/cases.json');
    await userEvent.click(screen.getByRole('button', { name: 'File' }));
    await userEvent.type(screen.getByLabelText('What changes'), 'Second print');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText(/Saved as draft v3/)).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      files: [
        { path: 'SKILL.md', content: '# Import' },
        { path: 'scripts/read.py', content: 'print(1)\nprint(2)' },
        { path: 'tests/cases.json', content: '' },
      ],
      note: 'Second print',
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('shows why the server refused the files', async () => {
    mockFetch({
      'POST /api/v1/skills/import-jira/versions': {
        status: 422,
        body: { type: 'x/missing_skill_md', title: 'A skill needs a SKILL.md.' },
      },
    });
    renderWithProviders(<SkillEditor slug="import-jira" files={FILES} onClose={vi.fn()} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Save draft' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
