import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { SkillReview } from '.';

const version = (number: number, files: Record<string, string>) => ({
  number,
  status: number === 1 ? 'approved' : 'in_review',
  note: 'commit bbbbbbb',
  created_by: 'monica',
  created_at: '2026-12-24T10:00:00Z',
  tests_passed: null,
  tests_total: null,
  files: Object.entries(files).map(([path, content]) => ({ path, content })),
});

const rest = 'a b c d e f g h'.split(' ').join('\n');

describe('SkillReview', () => {
  it('shows every file that changes, SKILL.md first, and leaves out the ones that stay', async () => {
    mockFetch({
      'GET /api/v1/skills/qa': { status: 200, body: { slug: 'qa', approved_version: 1 } },
      'GET /api/v1/skills/qa/versions/1': {
        status: 200,
        body: version(1, {
          'SKILL.md': `Test it.\n${rest}`,
          'a.sh': 'ls',
          'same.md': 'Same',
          'old.md': 'Old',
        }),
      },
      'GET /api/v1/skills/qa/versions/2': {
        status: 200,
        body: version(2, {
          'SKILL.md': `Test it twice.\n${rest}`,
          'a.sh': 'rm -r tmp',
          'same.md': 'Same',
        }),
      },
    });
    renderWithProviders(<SkillReview slug="qa" number={2} name="QA" />);
    const script = await screen.findByLabelText('Changes: a.sh');
    expect(within(script).getByText('rm -r tmp')).toBeInTheDocument();
    const files = screen.getAllByRole('group').map((d) => d.querySelector('summary')?.textContent);
    expect(files).toEqual(['SKILL.md', 'a.sh', 'old.md']);

    // Only what is near the change shows, until someone asks for the rest.
    expect(screen.queryByText('h')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show 5 lines that stay the same' }));
    expect(screen.getByText('h')).toBeInTheDocument();
  });
});
