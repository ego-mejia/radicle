import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeClient, mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import type { Flow } from '../../../../services/api/flows';
import { agent, detail, flow, line } from '../../test/fixtures';
import { FlowsView } from '.';

const template = flow({
  slug: 'bug',
  name: 'Fix it well',
  project: null,
  scope: 'global',
  latest: null,
});

function setup(flows: Flow[], role = 'member', path = '/flows') {
  const calls = mockFetch({
    'GET /api/v1/agents': { status: 200, body: [agent('agent-qa', 'Quina', 'QA')] },
    'GET /api/v1/projects': {
      status: 200,
      body: { items: [{ key: 'PA', name: 'ProyectoA', role }] },
    },
    'GET /api/v1/flows': { status: 200, body: flows },
    'POST /api/v1/flows': { status: 201, body: detail(line('Build')) },
  });
  renderWithProviders(<FlowsView />, makeClient(), path);
  return () => calls.find((c) => c.method === 'POST')?.body as Record<string, never>;
}

describe('the flows page', () => {
  it("lists the project's flows apart from the templates", async () => {
    setup([flow(), template]);
    const own = await screen.findByRole('link', { name: /Ship a feature/ });
    expect(screen.getByRole('region', { name: 'Templates' })).toHaveTextContent('Fix it well');
    expect(own).toHaveAttribute('href', '/flows/ship?project=PA');
    const card = own.closest('article')!;
    expect(card).toHaveTextContent('v1 published');
    expect(card).toHaveTextContent('Draft v2');
    fireEvent.click(within(card).getByRole('button', { name: 'Use' }));
    expect(await screen.findByRole('dialog', { name: 'Run Ship a feature' })).toBeInTheDocument();
  });

  it('starts one from a ready-made flow, without repeating a slug', async () => {
    const sent = setup([flow({ slug: 'fix-a-bug' })]);
    fireEvent.click(await screen.findByRole('button', { name: 'New flow' }));
    fireEvent.click(await screen.findByRole('radio', { name: /Fix a bug/ }));
    expect(screen.getByLabelText('Name')).toHaveValue('Fix a bug');
    fireEvent.click(screen.getByRole('button', { name: 'Create flow' }));
    await waitFor(() => expect(sent()).toMatchObject({ slug: 'fix-a-bug-2', project: 'PA' }));
    const { definition } = sent() as unknown as { definition: ReturnType<typeof line> };
    expect(definition.stages.map((s) => s.name)).toEqual(['Reproduce', 'Fix', 'Test', 'Close']);
    expect(definition.stages.every((s) => s.agent === 'agent-qa')).toBe(true);
    expect(definition.edges).toContainEqual(
      expect.objectContaining({ from: 'test', to: 'fix', when: 'Again', max_loops: 3 }),
    );
  });

  it('copies a template with its own slug, so it takes its place', async () => {
    const sent = setup([template]);
    fireEvent.click((await screen.findAllByRole('button', { name: 'New flow' }))[0]!);
    fireEvent.click(await screen.findByRole('radio', { name: /Fix it well/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Create flow' }));
    await waitFor(() => expect(sent()).toMatchObject({ slug: 'bug', based_on: 'bug' }));
    expect(sent()).not.toHaveProperty('definition');
  });

  it('only shows them to who reads the project, and says when there are none', async () => {
    setup([], 'viewer');
    expect(await screen.findByText('PA has no flows yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New flow' })).toBeNull();
    expect(screen.queryByLabelText('Describe the flow you want')).toBeNull();
  });
});
