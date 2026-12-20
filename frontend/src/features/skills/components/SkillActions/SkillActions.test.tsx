import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
  makeClient,
  ME,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import type { SkillDetail } from '../../../../services/api/skills';
import { SkillActions } from '.';

const skill = (status: string) =>
  ({ slug: 'import-jira', latest: { number: 2, status } }) as unknown as SkillDetail;

describe('SkillActions', () => {
  it('sends a draft to approval', async () => {
    const calls = mockFetch({
      'POST /api/v1/skills/import-jira/versions/2/submit': {
        status: 200,
        body: { number: 2, status: 'in_review' },
      },
    });
    renderWithProviders(<SkillActions skill={skill('draft')} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Send v2 for approval' }));
    expect(await screen.findByText('v2 went to approval.')).toBeInTheDocument();
    expect(calls.some((c) => c.path.endsWith('/versions/2/submit'))).toBe(true);
  });

  it('lets an admin approve a version in review and others only wait', async () => {
    const calls = mockFetch({
      'POST /api/v1/skills/import-jira/versions/2/approve': {
        status: 200,
        body: { number: 2, status: 'approved' },
      },
    });
    renderWithProviders(
      <SkillActions skill={skill('in_review')} />,
      makeClient({ ...ME, is_instance_admin: true }),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Approve v2' }));
    expect(calls.some((c) => c.path.endsWith('/versions/2/approve'))).toBe(true);
  });

  it('shows a member that the version waits for approval', async () => {
    mockFetch({});
    renderWithProviders(<SkillActions skill={skill('in_review')} />);
    expect(await screen.findByText('v2 waits for approval')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve v2' })).not.toBeInTheDocument();
  });
});
