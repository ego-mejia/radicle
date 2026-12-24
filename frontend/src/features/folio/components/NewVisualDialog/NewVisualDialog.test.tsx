import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { NewVisualDialog } from '.';
import { readCode, titleOf } from './source';

vi.mock('../Diagram', () => ({ Diagram: ({ source }: { source: string }) => <i>{source}</i> }));

const SVG = '<svg viewBox="0 0 10 10"><title>Services in Docker</title></svg>';
const SAYS = 'The services of the shop in Docker: the API, the worker and their ports.';
const page = { id: 'p1', slug: 'services', title: 'Services' };

function setup(status = 201, body: unknown = { node: page, published: true }) {
  const onClose = vi.fn();
  const calls = mockFetch({
    'GET /api/v1/projects': { status: 200, body: { items: [{ key: 'PA', name: 'ProyectoA' }] } },
    'POST /api/v1/folio/spaces/docs/visuals': { status, body },
  });
  renderWithProviders(<NewVisualDialog space="docs" onClose={onClose} />);
  return { onClose, calls };
}

describe('readCode', () => {
  it('tells an SVG, a page with buttons and a Mermaid diagram apart', () => {
    expect(readCode(SVG)).toMatchObject({ kind: 'diagram', title: 'Services in Docker' });
    expect(readCode('<button onclick="x()">Go</button>')?.kind).toBe('interactive');
    expect(readCode('graph TD; A-->B')).toMatchObject({
      kind: 'diagram',
      fixed: true,
      code: '```mermaid\ngraph TD; A-->B\n```',
    });
    expect(readCode('```chart{kind=bar}\n| a | b |\n```')).toMatchObject({ kind: 'chart' });
    expect(readCode('Just words')).toBeNull();
    expect(titleOf('mapa-de_la-tienda.svg')).toBe('Mapa de la tienda');
  });
});

describe('NewVisualDialog', () => {
  it('fills in what the file says and saves it once it is described', async () => {
    const { onClose, calls } = setup();
    // jsdom's files can't be read.
    const file = Object.assign(new File([SVG], 'services.svg', { type: 'image/svg+xml' }), {
      text: () => Promise.resolve(SVG),
    });
    await userEvent.upload(await screen.findByLabelText('Choose a file'), file);
    expect(await screen.findByDisplayValue('Services in Docker')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Diagram' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/40 more characters/)).toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Save' });
    expect(save).toBeDisabled();
    expect(screen.getByText(/today, Luis\./)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Description'), SAYS);
    await userEvent.selectOptions(screen.getByLabelText('Project'), 'PA');
    await userEvent.type(screen.getByLabelText('Tags'), 'docker, ports');
    await userEvent.click(save);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(await screen.findByText(/It can be found now, also from the chat/)).toBeInTheDocument();
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
  });

  it('shows a pasted diagram, and why the server did not take it', async () => {
    const problem = { type: 'x', title: 'Invalid', status: 422, detail: 'It loads a file.' };
    const { onClose } = setup(422, problem);
    const code = await screen.findByLabelText('Or paste its code');
    await userEvent.click(code);
    await userEvent.paste('Just words');
    expect(screen.getByText('Paste an SVG, HTML or a Mermaid diagram.')).toBeInTheDocument();
    await userEvent.clear(code);
    await userEvent.click(code);
    await userEvent.paste('graph TD; A-->B');
    expect(await screen.findByText('graph TD; A-->B', { selector: 'i' })).toBeInTheDocument();
    // A Mermaid diagram is a diagram: there is nothing to choose.
    expect(screen.getByRole('button', { name: 'Chart' })).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Title'), 'Flow');
    await userEvent.type(screen.getByLabelText('Description'), SAYS);
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('It loads a file.')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});
