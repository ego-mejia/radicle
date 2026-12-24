import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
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
  it('shows what each tag means; only the project’s own tags are edited here', async () => {
    renderWithProviders(
      <TagCatalogEditor
        rows={ROWS}
        own={[SIMPLE]}
        onChange={vi.fn()}
        editable
        template="Software"
        fileName="pa"
        showTickets
      />,
    );
    expect(await screen.findByText('Inherited from the template Software')).toBeInTheDocument();
    const quick = screen.getByText('#quick-fix').closest('tr')!;
    expect(within(quick).getByText('Template')).toBeInTheDocument();
    expect(within(quick).queryByRole('button', { name: 'Edit quick-fix' })).toBeNull();
    const simple = screen.getByText('#simple').closest('tr')!;
    expect(within(simple).getByText('Radicle checks it')).toBeInTheDocument();
    expect(within(simple).getByText('31')).toBeInTheDocument();
    expect(within(simple).getByRole('button', { name: 'Edit simple' })).toBeInTheDocument();
  });

  it('adds, edits and removes a tag', async () => {
    const onChange = vi.fn();
    renderWithProviders(
      <TagCatalogEditor rows={[SIMPLE]} own={[SIMPLE]} onChange={onChange} editable fileName="x" />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Tag' }));
    const form = screen.getByRole('form', { name: 'New tag' });
    fireEvent.change(within(form).getByLabelText('Tag'), { target: { value: 'Simple' } });
    expect(screen.getByText('That tag is already in the catalog.')).toBeInTheDocument();
    fireEvent.change(within(form).getByLabelText('Tag'), { target: { value: '#Infra' } });
    fireEvent.change(within(form).getByLabelText('Rules: it goes when'), {
      target: { value: 'text ~ docker\n\n migrations ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onChange).toHaveBeenLastCalledWith([
      SIMPLE,
      { tag: 'infra', description: '', rules: ['text ~ docker', 'migrations'] },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Edit simple' }));
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Up to 3 h' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onChange).toHaveBeenLastCalledWith([{ ...SIMPLE, description: 'Up to 3 h' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Remove simple' }));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('imports a JSON into the catalog and exports it', async () => {
    const onChange = vi.fn();
    renderWithProviders(
      <TagCatalogEditor rows={[QUICK]} own={[QUICK]} onChange={onChange} editable fileName="x" />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Import JSON' }));
    const json = screen.getByLabelText('Catalog JSON');
    fireEvent.change(json, { target: { value: '{"tag": "x"}' } });
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(await screen.findByText(/The catalog is a list/)).toBeInTheDocument();
    const text = JSON.stringify([{ ...QUICK, description: 'Tiny' }, SIMPLE]);
    fireEvent.change(json, { target: { value: text } });
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    expect(onChange).toHaveBeenCalledWith([{ ...QUICK, description: 'Tiny' }, SIMPLE]);
    expect(await screen.findByText('2 tags imported.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Export JSON' }));
    const code = await screen.findByText(/"tag": "quick-fix"/);
    expect(JSON.parse(code.textContent!)).toEqual([QUICK]);
  });

  it('saves the project’s catalog on every change', async () => {
    const catalog = { project: 'PA', template: null, entries: ROWS.slice(1), own: [SIMPLE] };
    const calls = mockFetch({
      'GET /api/v1/projects/PA/tag-catalog': { status: 200, body: catalog },
      'PUT /api/v1/projects/PA/tag-catalog': {
        status: 200,
        body: { ...catalog, entries: [], own: [] },
      },
    });
    renderWithProviders(<TagCatalogSection project={PROJECT} isAdmin />);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove simple' }));
    await waitFor(() => expect(screen.getByText(/No tags yet/)).toBeInTheDocument());
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ entries: [], mode: 'replace' });
  });
});
