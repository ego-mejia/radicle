import { EditorContent, useEditor } from '@tiptap/react';
import type { Editor as TipTap, JSONContent } from '@tiptap/core';
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { folioExtensions } from '../../editor/extensions';
import { toFolioDoc } from '../../editor/schema';

let editor: TipTap | null = null;

function Editor({ content }: { content: JSONContent }) {
  editor = useEditor({ extensions: folioExtensions(), content });
  return <EditorContent editor={editor} />;
}

const cell = (type: string, text: string): JSONContent => ({
  type,
  content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
});

describe('SuiteNodeView', () => {
  it('shows a visual as the reader will, and what an incomplete one still needs', async () => {
    const visual = (description: string): JSONContent => ({
      type: 'visual',
      attrs: { format: 'svg', code: '<svg/>', title: 'Raíz', description },
    });
    renderWithProviders(
      <Editor content={{ type: 'doc', content: [visual('Un círculo'), visual('')] }} />,
    );
    expect((await screen.findAllByTitle('Raíz'))[0]).toHaveAttribute('sandbox', 'allow-scripts');
    expect(screen.getByText(/without a description it isn't saved/)).toBeInTheDocument();
  });

  it('draws a chart from the table right before it', async () => {
    const table: JSONContent = {
      type: 'table',
      content: [
        { type: 'tableRow', content: [cell('tableHeader', 'Área'), cell('tableHeader', 'N')] },
        { type: 'tableRow', content: [cell('tableCell', 'Legal'), cell('tableCell', '3')] },
      ],
    };
    const chart = { type: 'chart', attrs: { kind: 'bar', source: 'table', title: 'Del cuadro' } };
    renderWithProviders(<Editor content={{ type: 'doc', content: [table, chart] }} />);
    expect(await screen.findByRole('img', { name: 'Del cuadro' })).toBeInTheDocument();
  });

  it('asks what an image or a diagram shows, and keeps what helps to find it', async () => {
    mockFetch({
      'GET /api/v1/projects': { status: 200, body: { items: [{ key: 'PA', name: 'ProyectoA' }] } },
    });
    const image = { type: 'image', attrs: { assetId: 'a1', alt: 'IMG_2041.png', size: 'large' } };
    renderWithProviders(<Editor content={{ type: 'doc', content: [image] }} />);
    expect(await screen.findByText(/it needs a description/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const panel = await screen.findByRole('complementary', { name: 'Image' });
    const type = (label: string, value: string) =>
      fireEvent.change(within(panel).getByLabelText(label), { target: { value } });
    type('Description', 'The front of the shop, with its new sign');
    type('Tags', 'Rótulo, Punto de venta, rótulo, !');
    await within(panel).findByRole('option', { name: 'PA · ProyectoA' });
    type('Project', 'PA');
    type('Type', 'diagram');
    expect(toFolioDoc(editor!.getJSON()).content?.[0]?.attrs).toEqual({
      assetId: 'a1',
      alt: 'The front of the shop, with its new sign',
      size: 'large',
      kind: 'diagram',
      tags: ['rotulo', 'punto-de-venta'],
      project: 'PA',
    });
    expect(screen.queryByText(/it needs a description/)).not.toBeInTheDocument();
  });
});
