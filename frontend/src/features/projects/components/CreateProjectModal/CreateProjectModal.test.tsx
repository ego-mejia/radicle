import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AREA_COLORS } from '../../../../styles/theme';
import { mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { CreateProjectModal } from '.';

const TEMPLATES = [{ id: 'tpl-1', name: 'Software', is_default: true }];

async function setup(status = 201) {
  const calls = mockFetch({
    'GET /api/v1/templates': { status: 200, body: { items: TEMPLATES } },
    'GET /api/v1/templates/tpl-1': {
      status: 200,
      body: {
        id: 'tpl-1',
        name: 'Software',
        config: { workflows: {}, custom_fields: [], areas: [] },
      },
    },
    'POST /api/v1/projects':
      status === 201
        ? { status: 201, body: { key: 'WEB', name: 'Web' } }
        : {
            status: 422,
            body: {
              status: 422,
              detail: 'Area Design is listed twice. Give each area its own name.',
              errors: [],
            },
          },
  });
  renderWithProviders(<CreateProjectModal open onOpenChange={() => {}} />);
  await screen.findByRole('dialog');
  return calls;
}

function fillProject() {
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Web' } });
  fireEvent.change(screen.getByLabelText('Key'), { target: { value: 'web' } });
}

const nameInputs = () => screen.getAllByRole('textbox', { name: 'Area name' });

describe('CreateProjectModal', () => {
  it('suggests three areas, each with its own icon and color', async () => {
    await setup();
    expect(nameInputs().map((input) => (input as HTMLInputElement).value)).toEqual([
      'Product',
      'Engineering',
      'Design',
    ]);
    expect(screen.getByRole('button', { name: 'Color of Product' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Icon for Product' })).toBeInTheDocument();
  });

  it('creates the project with the areas you wrote, colors included', async () => {
    const calls = await setup();
    fillProject();
    fireEvent.click(screen.getByRole('button', { name: 'Remove Design' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add area' }));
    fireEvent.change(nameInputs()[2]!, { target: { value: '  Backend  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Color of Backend' }));
    const palette = await screen.findByRole('listbox', { name: 'Color of Backend' });
    fireEvent.click(within(palette).getByRole('option', { name: 'Red' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true));
    const body = calls.find((c) => c.method === 'POST')!.body as {
      key: string;
      areas: { name: string; color: string; icon: string | null }[];
    };
    expect(body.key).toBe('WEB');
    expect(body.areas.map((a) => a.name)).toEqual(['Product', 'Engineering', 'Backend']);
    expect(body.areas[2]!.color).toBe(AREA_COLORS.red);
    expect(body.areas[0]!.icon).toBe('layout-dashboard');
  });

  it('gives a new area a color no other area uses', async () => {
    await setup();
    fireEvent.click(screen.getByRole('button', { name: 'Add area' }));
    fireEvent.change(nameInputs()[3]!, { target: { value: 'Backend' } });
    const colors = ['Product', 'Engineering', 'Design', 'Backend'].map(
      (name) => screen.getByRole('button', { name: `Color of ${name}` }).innerHTML,
    );
    expect(new Set(colors).size).toBe(4);
  });

  it('leaves out rows without a name', async () => {
    const calls = await setup();
    fillProject();
    fireEvent.click(screen.getByRole('button', { name: 'Add area' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true));
    const body = calls.find((c) => c.method === 'POST')!.body as { areas: unknown[] };
    expect(body.areas).toHaveLength(3);
  });

  it('shows what to fix when the server refuses the areas', async () => {
    await setup(422);
    fillProject();
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(await screen.findByText(/listed twice/)).toBeInTheDocument();
  });
});
