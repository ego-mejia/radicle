import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import type { SkillVersionDetail } from '../../../../services/api/skills';
import { SkillTests } from '.';

const version = (extra: Partial<SkillVersionDetail>) =>
  ({
    number: 2,
    tests_passed: null,
    tests_total: null,
    test_log: null,
    tested_at: null,
    created_at: '2026-12-18T10:00:00Z',
    ...extra,
  }) as SkillVersionDetail;

describe('SkillTests', () => {
  it('shows the score and the console of the last run', async () => {
    renderWithProviders(
      <SkillTests
        slug="import-jira"
        version={version({ tests_passed: 4, tests_total: 5, test_log: 'case 3 failed' })}
      />,
    );
    expect(await screen.findByText('4/5')).toBeInTheDocument();
    expect(screen.getByLabelText('Console of the last run')).toHaveTextContent('case 3 failed');
    expect(screen.getByText('run_skill_test import-jira')).toBeInTheDocument();
  });

  it('says when the version has not been tested', async () => {
    renderWithProviders(<SkillTests slug="x" version={version({})} />);
    expect(await screen.findByText(/v2 has no test run yet/)).toBeInTheDocument();
  });
});
