import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { SAVED, SUMMARY } from '../../../customViews/test/fixtures';
import { docsBlock } from '../../../customViews/lib/docsBlock';
import { customViewIn } from '../../editor/visualNodes';
import { ViewFields } from '../BlockPanel/components/BlockFields/components/ViewFields';
import { DocContent } from '../DocContent';
import { b, doc } from '../DocContent/testDoc';

const page = (attrs: object) =>
  renderWithProviders(<DocContent doc={doc(b('customView', { customView: 'v1', ...attrs }))} />);

describe('ViewEmbed', () => {
  it('draws the saved view in its range, with a link to it', async () => {
    const calls = mockFetch({ 'GET /api/v1/views/v1': { status: 200, body: SAVED } });
    page({ range: 'month', title: 'Old name' });
    expect(await screen.findByText('Ship the search')).toBeInTheDocument();
    expect(screen.getByText('My progress')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the view' })).toHaveAttribute(
      'href',
      '/views/v1',
    );
    expect(calls[0]!.path).toContain('range=month');
  });

  it('keeps its name and says so when the reader cannot open it', async () => {
    mockFetch({});
    page({ title: 'My progress' });
    expect(await screen.findByRole('alert')).toHaveTextContent("it wasn't shared with you");
    expect(screen.getByText('My progress')).toBeInTheDocument();
  });

  it('reads back what Copy for Docs gives, and nothing else', () => {
    const id = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    expect(customViewIn(docsBlock({ id, title: 'My "best" week' }))).toEqual({
      customView: id,
      range: null,
      title: 'My best week',
    });
    expect(customViewIn(`::view{id=${id} range=month}`)?.range).toBe('month');
    expect(customViewIn(`see ::view{id=${id}}`)).toBeNull();
  });

  it('is picked among the views you can open', async () => {
    mockFetch({ 'GET /api/v1/views': { status: 200, body: { items: [SUMMARY] } } });
    const onChange = vi.fn();
    renderWithProviders(<ViewFields attrs={{ customView: '' }} onChange={onChange} />);
    await screen.findByRole('option', { name: 'My progress' });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'View' }), 'v1');
    expect(onChange).toHaveBeenCalledWith({ customView: 'v1', title: 'My progress' });
  });
});
