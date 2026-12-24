import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PROJECT } from '../../../../test/fixtures';
import { makeClient, mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { NO_PLAN } from '../../components/MilestonePlan/fixtures';
import { PLAN } from '../../fixtures';
import { MilestoneView } from '.';

vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<typeof import('@tanstack/react-router')>()),
  useParams: () => ({ key: 'pa', name: 'V1' }),
  useSearch: () => search,
  useNavigate: () => navigate,
}));
const navigate = vi.fn();
let search: { tab?: 'load' | 'plan' } = {};

const project = { status: 200, body: { ...PROJECT, permissions: ['ticket.edit'] } };

describe('MilestoneView', () => {
  it('shows the figures and each wave with its tickets', async () => {
    mockFetch({
      'GET /api/v1/projects/PA': project,
      'GET /api/v1/projects/PA/milestones/V1/waves': { status: 200, body: PLAN },
    });
    renderWithProviders(<MilestoneView />, makeClient());
    expect(await screen.findByRole('heading', { name: 'V1' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Figures' })).toHaveTextContent('40 min');
    const first = within(screen.getByRole('list', { name: 'Wave 1' }));
    expect(first.getByRole('link', { name: 'Export the data' })).toHaveAttribute('href', '/t/PA-1');
    expect(first.getByRole('button', { name: 'Move PA-1 to another wave' })).toBeInTheDocument();
  });

  it('keeps the open tab in the URL', async () => {
    mockFetch({
      'GET /api/v1/projects/PA': project,
      'GET /api/v1/projects/PA/milestones/V1/waves': { status: 200, body: PLAN },
    });
    renderWithProviders(<MilestoneView />, makeClient());
    fireEvent.click(await screen.findByRole('tab', { name: 'Load' }));
    expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ search: { tab: 'load' } }));
    search = { tab: 'load' };
    renderWithProviders(<MilestoneView />, makeClient());
    expect(await screen.findByRole('button', { name: 'See as a table' })).toBeInTheDocument();
    search = {};
  });

  it('starts on its plan while it has no tickets', async () => {
    mockFetch({
      'GET /api/v1/projects/PA': project,
      'GET /api/v1/projects/PA/milestones/V1/waves': {
        status: 200,
        body: { ...PLAN, waves: [], blocks: PLAN.blocks.slice(0, 1) },
      },
      'GET /api/v1/folio/me': { status: 200, body: { role: 'reader' } },
      'GET /api/v1/folio/plans/PA/V1': { status: 200, body: NO_PLAN },
    });
    renderWithProviders(<MilestoneView />, makeClient());
    expect(await screen.findByText('V1 has no plan yet')).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((x) => x.textContent)).toEqual(['Plan']);
  });

  it('says when the milestone is not there', async () => {
    mockFetch({ 'GET /api/v1/projects/PA': project });
    renderWithProviders(<MilestoneView />, makeClient());
    expect(await screen.findByText(/This milestone doesn't exist/)).toBeInTheDocument();
  });
});
