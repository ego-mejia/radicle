import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { TagPicker } from '.';

const entry = (tag: string, description: string, rules: string[], checked: boolean[]) => ({
  tag,
  description,
  rules,
  checked,
  source: 'project',
  tickets: 0,
});
const CATALOG = {
  project: 'PA',
  template: null,
  own: [],
  entries: [
    entry('quick-fix', 'Small fix', ['no design change', 'type = bug'], [false, true]),
    entry('simple', 'Up to 4 h', ['estimate_hours <= 4'], [true]),
  ],
};
const rule = (text: string, checked: boolean, holds: boolean | null) => ({ text, checked, holds });
const SUGGEST = {
  suggested: ['simple'],
  tags: [
    {
      tag: 'quick-fix',
      description: 'Small fix',
      suggested: false,
      rules: [rule('no design change', false, null), rule('type = bug', true, false)],
    },
    {
      tag: 'simple',
      description: 'Up to 4 h',
      suggested: true,
      rules: [rule('estimate_hours <= 4', true, true)],
    },
  ],
};
const DRAFT = { title: 'Fix the theme', type: 'task' as const, estimate_hours: 2 };

describe('TagPicker', () => {
  it('suggests the tags whose checked rules hold and shows what each tag means', async () => {
    const calls = mockFetch({
      'GET /api/v1/projects/PA/tag-catalog': { status: 200, body: CATALOG },
      'POST /api/v1/projects/PA/tag-catalog/suggest': { status: 200, body: SUGGEST },
    });
    const onChange = vi.fn();
    renderWithProviders(
      <TagPicker project="PA" tags={['quick-fix']} onChange={onChange} draft={DRAFT} />,
    );
    const suggestion = await screen.findByRole('button', { name: '+ simple' });
    expect(suggestion).toHaveAttribute('title', 'Holds: estimate_hours <= 4');
    expect(screen.getAllByText('#quick-fix')[0]).toHaveAttribute(
      'title',
      'Small fix\n• no design change\n• type = bug',
    );
    const body = calls.find((c) => c.method === 'POST')?.body;
    expect(body).toMatchObject({ ...DRAFT, tags: ['quick-fix'] });

    fireEvent.click(screen.getByText('See the catalog (2 tags)'));
    expect(screen.getByText('Up to 4 h')).toBeInTheDocument();
    expect(screen.getByLabelText('holds')).toBeInTheDocument();
    expect(screen.getByLabelText('does not hold')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add quick-fix' })).toBeDisabled();

    fireEvent.click(suggestion);
    expect(onChange).toHaveBeenCalledWith(['quick-fix', 'simple']);
  });

  it('does not ask for suggestions when no rule can be checked', async () => {
    const plain = { ...CATALOG, entries: [entry('infra', 'Servers', ['touches Docker'], [false])] };
    const calls = mockFetch({
      'GET /api/v1/projects/PA/tag-catalog': { status: 200, body: plain },
    });
    const onChange = vi.fn();
    renderWithProviders(<TagPicker project="PA" tags={[]} onChange={onChange} draft={DRAFT} />);
    fireEvent.click(await screen.findByText('See the catalog (1 tag)'));
    fireEvent.click(screen.getByRole('button', { name: 'Add infra' }));
    expect(onChange).toHaveBeenCalledWith(['infra']);
    await new Promise((resolve) => setTimeout(resolve, 400));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(false));
  });
});
