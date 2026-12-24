import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PROJECT } from '../../../../test/fixtures';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { TagCatalogSection } from '../../../settings/components/TagCatalogSection';
import { TagCatalogEditor } from '.';

const QUICK = { tag: 'quick-fix', description: 'Small fix', rules: ['no design change'] };
const SIMPLE = { tag: 'simple', description: 'Up to 4 h', rules: ['estimate_hours <= 4'] };
const ROWS = [
  { ...QUICK, checked: [false], source: 'template' as const, tickets: 8 },
  { ...SIMPLE, checked: [true], source: 'project' as const, tickets: 31 },
];

describe('TagCatalogEditor', () => {
  it('shows what each tag means, its rules and where it comes from', async () => {
    renderWithProviders(<TagCatalogEditor rows={ROWS} template="Software" showTickets />);
    expect(await screen.findByText('Inherited from the template Software')).toBeInTheDocument();
    const quick = screen.getByText('#quick-fix').closest('tr')!;
    expect(within(quick).getByText('Small fix')).toBeInTheDocument();
    expect(within(quick).getByText('Template')).toBeInTheDocument();
    expect(within(quick).queryByText('Radicle checks it')).toBeNull();
    const simple = screen.getByText('#simple').closest('tr')!;
    expect(within(simple).getByText('Radicle checks it')).toBeInTheDocument();
    expect(within(simple).getByText('31')).toBeInTheDocument();
  });

  it('says when there are no tags yet', async () => {
    renderWithProviders(<TagCatalogEditor rows={[]} />);
    expect(await screen.findByText(/No tags yet/)).toBeInTheDocument();
  });

  it('loads the project’s catalog in settings', async () => {
    const catalog = { project: 'PA', template: null, entries: ROWS.slice(1), own: [SIMPLE] };
    mockFetch({ 'GET /api/v1/projects/PA/tag-catalog': { status: 200, body: catalog } });
    renderWithProviders(<TagCatalogSection project={PROJECT} isAdmin />);
    expect(await screen.findByText('#simple')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tag catalog' })).toBeInTheDocument();
  });
});
