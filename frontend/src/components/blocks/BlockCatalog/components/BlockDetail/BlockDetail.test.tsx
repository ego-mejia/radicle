import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../../../test/renderWithProviders';
import { BlockDetail } from '.';
import type { KitEntry } from '../../../types';
import { schemaProps, typeOf } from '../../props';

const note: KitEntry = {
  id: 'note',
  group: 'actions',
  description: 'A short remark',
  schema: {
    properties: {
      type: { const: 'note' },
      tone: { enum: ['info', 'ok', 'warn'] },
      text: { type: 'string' },
    },
    required: ['type', 'text'],
  },
  example: { type: 'note', tone: 'warn', text: 'Three tickets are late.' },
};

describe('BlockDetail', () => {
  it('reads a schema as fields people understand', () => {
    expect(typeOf({ anyOf: [{ type: 'integer' }, { type: 'string' }, { type: 'null' }] })).toBe(
      'number | string',
    );
    expect(typeOf({ type: 'array', items: { $ref: '#/$defs/Tile' } })).toBe('Tile[]');
    expect(schemaProps(note.schema)).toEqual([
      { name: 'tone', type: 'info | ok | warn', required: false },
      { name: 'text', type: 'string', required: true },
    ]);
  });

  it('shows what the block is for, its fields and its example', async () => {
    const onClose = vi.fn();
    renderWithProviders(<BlockDetail entry={note} onClose={onClose} />);
    const detail = await screen.findByRole('region', { name: 'Note' });
    expect(detail).toHaveTextContent('A short remark: information, good news or a warning.');
    const rows = within(within(detail).getByRole('table')).getAllByRole('row');
    expect(rows[2]).toHaveTextContent('textstringYes');
    expect(within(detail).getByRole('alert')).toHaveTextContent('Three tickets are late.');
    expect(within(detail).getByLabelText('Example data')).toHaveTextContent('"tone": "warn"');
    expect(detail).toHaveTextContent('Docs pagesViews in the chat');
    fireEvent.click(within(detail).getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('says how to ask for it when it comes with the data of a project', async () => {
    const entry = { ...note, live: true, tool: 'compose_view', prompt: 'Sum up the shop' };
    renderWithProviders(<BlockDetail entry={entry} onClose={vi.fn()} />);
    const detail = await screen.findByRole('region', { name: 'Note' });
    expect(detail).toHaveTextContent('Ask for itSum up the shop');
    expect(within(detail).getByRole('heading', { name: 'With your data' })).toBeInTheDocument();
  });
});
