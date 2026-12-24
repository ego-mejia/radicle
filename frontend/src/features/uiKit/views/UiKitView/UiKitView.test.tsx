import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { UiKitView } from '.';

const entry = (id: string, group: string, example: object, more: object = {}) => ({
  id,
  group,
  description: id,
  schema: { properties: { type: { const: id }, text: { type: 'string' } }, required: ['text'] },
  example: { type: id, ...example },
  live: true,
  tool: 'compose_view',
  prompt: `Draw a ${id} of the shop`,
  ...more,
});
const note = entry('note', 'actions', { tone: 'ok', text: 'The shop closed 13 tickets.' });
const stepper = entry(
  'stepper',
  'flows',
  { steps: [{ label: 'Plan', status: 'done' }] },
  { live: false },
);
const kit = (project: string, ...items: object[]) => ({
  status: 200,
  body: { project, groups: ['flows', 'actions'], items },
});
const projects = [
  { key: 'WEB', name: 'Shop' },
  { key: 'APP', name: 'Phone app' },
];

describe('UiKitView', () => {
  const writeText = vi.fn();
  beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, language: 'en', clipboard: { writeText } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('draws the blocks with the data of a project and copies their prompt', async () => {
    const calls = mockFetch({
      'GET /api/v1/projects': { status: 200, body: { items: projects } },
      'GET /api/v1/projects/WEB/view-blocks': kit('WEB', stepper, note),
    });
    renderWithProviders(<UiKitView />);
    const card = await screen.findByRole('article', { name: 'Note' });
    expect(card).toHaveTextContent('The shop closed 13 tickets.');
    expect(card).toHaveTextContent('compose_view');
    expect(card).not.toHaveTextContent('Example');
    expect(screen.getByRole('article', { name: 'Steps' })).toHaveTextContent('Example');
    expect(screen.getByRole('button', { name: 'WEB' })).toHaveAttribute('aria-pressed', 'true');
    expect(calls.map((c) => c.path)).toContain('/api/v1/projects/WEB/view-blocks?lang=en');

    fireEvent.click(within(card).getByRole('button', { name: 'Copy prompt' }));
    expect(await screen.findByText('Prompt copied. Paste it in Orca or Claude.')).toBeVisible();
    expect(writeText).toHaveBeenCalledWith('Draw a note of the shop');

    fireEvent.click(screen.getByRole('button', { name: 'Actions' }));
    expect(screen.queryByRole('article', { name: 'Steps' })).not.toBeInTheDocument();
  });

  it('shows a block as it comes out in the chat and the data it takes', async () => {
    mockFetch({
      'GET /api/v1/projects': { status: 200, body: { items: projects } },
      'GET /api/v1/projects/WEB/view-blocks': kit('WEB', stepper),
    });
    renderWithProviders(<UiKitView />);
    fireEvent.click(await screen.findByRole('button', { name: 'See it in the chat' }));
    const dialog = await screen.findByRole('dialog', { name: 'Steps' });
    expect(dialog).toHaveTextContent('Draw a stepper of the shop');
    expect(dialog).toHaveTextContent('radicle · compose_view');
    expect(dialog).toHaveTextContent('This project has nothing to draw it with yet');
    fireEvent.click(within(dialog).getByRole('tab', { name: 'The data it takes' }));
    expect(within(dialog).getByRole('table')).toHaveTextContent('textstringYes');
    expect(within(dialog).getByLabelText('Example data')).toHaveTextContent('"label": "Plan"');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says how to connect each chat, with this Radicle’s address', async () => {
    mockFetch({
      'GET /api/v1/projects': { status: 200, body: { items: projects } },
      'GET /api/v1/projects/WEB/view-blocks': kit('WEB', note),
    });
    renderWithProviders(<UiKitView />);
    const card = await screen.findByRole('region', { name: 'Connect your chat' });
    const paste = () => within(card).getByLabelText('What to paste').textContent ?? '';
    const url = `${window.location.origin}/mcp`;
    expect(JSON.parse(paste())).toEqual({
      mcpServers: {
        radicle: { type: 'http', url, headers: { Authorization: 'Bearer YOUR_TOKEN' } },
      },
    });
    fireEvent.click(within(card).getByRole('tab', { name: 'Claude Desktop' }));
    expect(JSON.parse(paste()).mcpServers.radicle.args).toEqual([
      '-y',
      'mcp-remote',
      url,
      '--header',
      'Authorization: Bearer YOUR_TOKEN',
    ]);
    fireEvent.click(within(card).getByRole('tab', { name: 'Claude Code' }));
    expect(paste()).toContain(`claude mcp add --transport http radicle ${url}`);
    fireEvent.click(within(card).getByRole('button', { name: 'Copy' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(paste()));
    expect(within(card).getByRole('link', { name: 'Create a token' })).toHaveAttribute(
      'href',
      '/me',
    );
  });

  it('shows the examples without projects, and offers to retry', async () => {
    const bare = { ...note, live: undefined, tool: undefined, prompt: undefined };
    let up = false;
    mockFetch({
      'GET /api/v1/projects': { status: 200, body: { items: [] } },
      'GET /api/v1/view-blocks': () =>
        up ? kit('', bare) : { status: 500, body: { title: 'Down' } },
    });
    renderWithProviders(<UiKitView />);
    const retry = await screen.findByRole('button', { name: 'Retry' });
    up = true;
    fireEvent.click(retry);
    const card = await screen.findByRole('article', { name: 'Note' });
    expect(within(card).queryByRole('button', { name: 'Copy prompt' })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Data from' })).not.toBeInTheDocument();
  });

  it('draws the visuals of the project from Docs; an example keeps its icon', async () => {
    const items = (id: string, title: string) => [{ id, title, kind: 'image' }];
    mockFetch({
      'GET /api/v1/projects': { status: 200, body: { items: projects } },
      'GET /api/v1/projects/WEB/view-blocks': kit(
        'WEB',
        entry('visuals', 'flows', {
          items: [...items('p1.aa', 'Shop front'), ...items('example-a', 'Made up')],
        }),
      ),
      'GET /api/v1/folio/visuals/p1.aa': {
        status: 200,
        body: { id: 'p1.aa', kind: 'image', block: { type: 'image', attrs: { assetId: 'a1' } } },
      },
    });
    renderWithProviders(<UiKitView />);
    const card = await screen.findByRole('article', { name: 'Visuals' });
    await waitFor(() =>
      expect(card.querySelector('img')).toHaveAttribute('src', '/api/v1/folio/assets/a1'),
    );
    expect(card.querySelectorAll('img')).toHaveLength(1);
    expect(card).toHaveTextContent('Made up');
  });
});
