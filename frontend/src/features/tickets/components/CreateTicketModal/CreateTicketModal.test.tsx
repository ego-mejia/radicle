import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '../../../../i18n';
import { MEMBER_PERMISSIONS, PROJECT, TICKET } from '../../../../test/fixtures';
import {
  ME,
  makeClient,
  mockFetch,
  renderWithProviders,
} from '../../../../test/renderWithProviders';
import { CreateTicketModal } from '.';

const upload = vi.fn();
vi.mock('../../../../services/api/attachments', async (original) => ({
  ...(await original<typeof import('../../../../services/api/attachments')>()),
  uploadAttachment: (...args: unknown[]) => upload(...args),
}));

const SCHEMA = {
  type: 'task',
  operation: 'create',
  transition: null,
  from_screen: true,
  fields: [
    { field: 'title', label: 'Title', kind: 'text', required: true, options: null, areas: null },
    {
      field: 'area',
      label: 'Area',
      kind: 'area',
      required: true,
      options: ['Backend', 'Legal'],
      areas: null,
    },
    {
      field: 'cf.environment',
      label: 'Environment',
      kind: 'select',
      required: true,
      options: ['prod', 'dev'],
      areas: null,
    },
    {
      field: 'due_date',
      label: 'Due date',
      kind: 'date',
      required: false,
      options: null,
      areas: null,
    },
  ],
};

describe('CreateTicketModal', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('builds the form from the screen and checks required fields before sending', async () => {
    const calls = mockFetch({
      'GET /api/v1/projects/PA': { status: 200, body: PROJECT },
      'GET /api/v1/projects/PA/schema': { status: 200, body: SCHEMA },
      'POST /api/v1/projects/PA/tickets': { status: 201, body: TICKET },
    });
    renderWithProviders(
      <CreateTicketModal defaults={{ project: 'PA' }} onClose={() => undefined} />,
    );
    await userEvent.type(await screen.findByRole('textbox', { name: 'Title *' }), 'Login falla');
    const env = await screen.findByRole('combobox', { name: 'Environment *' });
    expect(screen.queryByRole('combobox', { name: /Priority/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(await screen.findAllByText('Required')).toHaveLength(2);
    expect(calls.some((c) => c.method === 'POST')).toBe(false);

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Area *' }), 'Backend');
    await userEvent.selectOptions(env, 'prod');
    await userEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST')).toBe(true));
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post.body).toMatchObject({
      type: 'task',
      title: 'Login falla',
      area: 'Backend',
      priority: 'medium',
      custom_fields: { environment: 'prod' },
    });
  });
});

describe('pasting a file before the ticket exists', () => {
  beforeEach(() => {
    i18n.changeLanguage('en');
    URL.createObjectURL = () => 'blob:shot';
    URL.revokeObjectURL = () => undefined;
    upload.mockReset().mockResolvedValue({ markdown: '![shot.png](/a/1)' });
  });

  it('shows it, then uploads it and puts its markdown in the description', async () => {
    const field = (name: string) => ({
      field: name,
      label: name,
      kind: 'text',
      required: name === 'title',
      options: null,
      areas: null,
    });
    const calls = mockFetch({
      'GET /api/v1/projects/PA': { status: 200, body: PROJECT },
      'GET /api/v1/projects/PA/schema': {
        status: 200,
        body: { ...SCHEMA, fields: [field('title'), field('description_md')] },
      },
      'POST /api/v1/projects/PA/tickets': (_, body) => ({
        status: 201,
        body: { ...TICKET, description_md: (body as { description_md: string }).description_md },
      }),
      'GET /api/v1/tickets/PA-4': { status: 200, body: { ...TICKET, version: 5 } },
      'PATCH /api/v1/tickets/PA-4': { status: 200, body: TICKET },
    });
    renderWithProviders(
      <CreateTicketModal defaults={{ project: 'PA' }} onClose={() => undefined} />,
    );
    await userEvent.type(await screen.findByRole('textbox', { name: 'Title *' }), 'Broken');
    const file = new File(['png'], 'shot.png', { type: 'image/png' });
    const editor = await screen.findByRole('textbox', { name: 'Description' });
    fireEvent.paste(editor, { clipboardData: { files: [file], items: [] } });
    expect(await screen.findByRole('img', { name: 'shot.png' })).toBeInTheDocument();
    expect(screen.getByText('Uploads when the ticket is created')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    expect(upload).toHaveBeenCalledWith('PA-4', file);
    expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({
      description_md: '![shot.png](/a/1)',
      expected_version: 5,
    });
  });
});

describe('when the ticket has nowhere to go yet', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  const NO_AREAS = {
    ...SCHEMA,
    fields: [SCHEMA.fields[0], { ...SCHEMA.fields[1], options: [] }],
  };

  it('lets an admin create the first project without losing the title', async () => {
    const admin = { ...ME, is_instance_admin: true, projects: [] };
    const calls = mockFetch({
      'GET /api/v1/templates': { status: 200, body: { items: [] } },
      'POST /api/v1/projects': { status: 201, body: { key: 'WEB', name: 'Web' } },
      'GET /api/v1/me': {
        status: 200,
        body: {
          ...admin,
          projects: [{ key: 'WEB', name: 'Web', role: 'admin', permissions: ['ticket.create'] }],
        },
      },
      'GET /api/v1/projects/WEB': { status: 200, body: { ...PROJECT, key: 'WEB' } },
      'GET /api/v1/projects/WEB/schema': { status: 200, body: SCHEMA },
    });
    renderWithProviders(
      <CreateTicketModal defaults={{}} onClose={() => undefined} />,
      makeClient(admin),
    );
    await userEvent.type(await screen.findByRole('textbox', { name: 'Title *' }), 'Login falla');
    expect(screen.getByText('Create a project first')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Create project' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create project' });
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Web' } });
    fireEvent.change(within(dialog).getByLabelText('Key'), { target: { value: 'WEB' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Create project' })).not.toBeInTheDocument(),
    );
    expect(await screen.findByRole('option', { name: 'WEB · Web' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Project' })).toHaveValue('WEB');
    expect(screen.getByRole('textbox', { name: 'Title *' })).toHaveValue('Login falla');
    expect(screen.queryByText('Create a project first')).not.toBeInTheDocument();
    expect(calls.some((c) => c.path === '/api/v1/projects' && c.method === 'POST')).toBe(true);
  });

  it('tells someone who cannot create projects whom to ask, without a button', async () => {
    mockFetch({});
    renderWithProviders(
      <CreateTicketModal defaults={{}} onClose={() => undefined} />,
      makeClient({ ...ME, projects: [] }),
    );
    expect(await screen.findByText(/Ask an admin to create one/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create project' })).not.toBeInTheDocument();
  });

  it('adds the first area right in the form and picks it', async () => {
    let areas: string[] = [];
    const calls = mockFetch({
      'GET /api/v1/projects/PA': { status: 200, body: PROJECT },
      'GET /api/v1/projects/PA/schema': () => ({
        status: 200,
        body: { ...NO_AREAS, fields: [SCHEMA.fields[0], { ...SCHEMA.fields[1], options: areas }] },
      }),
      'POST /api/v1/projects/PA/areas': (_, body) => {
        areas = [(body as { name: string }).name];
        return { status: 201, body: { name: areas[0] } };
      },
    });
    const settings = [
      { ...ME.projects![0]!, permissions: [...MEMBER_PERMISSIONS, 'project.settings'] },
    ];
    renderWithProviders(
      <CreateTicketModal defaults={{ project: 'PA' }} onClose={() => undefined} />,
      makeClient({ ...ME, projects: settings }),
    );
    expect(await screen.findByText('This project has no areas yet')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: 'Area name' }), 'Backend');
    await userEvent.click(screen.getByRole('button', { name: 'Add area' }));

    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Area *' })).toHaveValue('Backend'),
    );
    expect(screen.queryByText('This project has no areas yet')).not.toBeInTheDocument();
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post.body).toMatchObject({ name: 'Backend', color: expect.stringMatching(/^#/) });
  });

  it('shows why the area could not be added', async () => {
    mockFetch({
      'GET /api/v1/projects/PA': { status: 200, body: PROJECT },
      'GET /api/v1/projects/PA/schema': { status: 200, body: NO_AREAS },
      'POST /api/v1/projects/PA/areas': {
        status: 409,
        body: { status: 409, detail: 'Area Backend already exists.', errors: [] },
      },
    });
    const settings = [
      { ...ME.projects![0]!, permissions: [...MEMBER_PERMISSIONS, 'project.settings'] },
    ];
    renderWithProviders(
      <CreateTicketModal defaults={{ project: 'PA' }} onClose={() => undefined} />,
      makeClient({ ...ME, projects: settings }),
    );
    await userEvent.type(await screen.findByRole('textbox', { name: 'Area name' }), 'Backend');
    await userEvent.click(screen.getByRole('button', { name: 'Add area' }));
    expect(await screen.findByText('Area Backend already exists.')).toBeInTheDocument();
  });

  it('asks members without project settings to get an admin to add an area', async () => {
    mockFetch({
      'GET /api/v1/projects/PA': { status: 200, body: PROJECT },
      'GET /api/v1/projects/PA/schema': { status: 200, body: NO_AREAS },
    });
    renderWithProviders(
      <CreateTicketModal defaults={{ project: 'PA' }} onClose={() => undefined} />,
    );
    expect(await screen.findByText(/Ask a project admin/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add area' })).not.toBeInTheDocument();
  });

  it('puts tags under the title and adds the ones the rules suggest', async () => {
    const tags = { field: 'tags', label: 'Tags', kind: 'tags', required: false };
    const schema = {
      ...SCHEMA,
      fields: [SCHEMA.fields[0], { ...tags, options: null, areas: null }],
    };
    const entry = { tag: 'simple', description: 'Up to 4 h', rules: ['type = task'] };
    const calls = mockFetch({
      'GET /api/v1/projects/PA': { status: 200, body: PROJECT },
      'GET /api/v1/projects/PA/schema': { status: 200, body: schema },
      'GET /api/v1/projects/PA/tag-catalog': {
        status: 200,
        body: {
          project: 'PA',
          template: null,
          own: [entry],
          entries: [{ ...entry, checked: [true], source: 'project', tickets: 0 }],
        },
      },
      'POST /api/v1/projects/PA/tag-catalog/suggest': {
        status: 200,
        body: { suggested: ['simple'], tags: [] },
      },
      'POST /api/v1/projects/PA/tickets': { status: 201, body: TICKET },
    });
    renderWithProviders(
      <CreateTicketModal defaults={{ project: 'PA' }} onClose={() => undefined} />,
    );
    await userEvent.type(await screen.findByRole('textbox', { name: 'Title *' }), 'Tema');
    await userEvent.click(await screen.findByRole('button', { name: '+ simple' }));
    await userEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith('/tickets'))?.body).toMatchObject({
        title: 'Tema',
        tags: ['simple'],
      }),
    );
  });
});
