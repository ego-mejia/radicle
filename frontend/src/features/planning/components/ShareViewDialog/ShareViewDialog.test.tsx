import { fireEvent, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlanView } from '../../../../services/api/planningViews';
import { makeClient, mockFetch, renderWithProviders } from '../../../../test/renderWithProviders';
import { planView } from '../../test/fixtures';
import * as text from '../../lib/tableText';
import { ShareViewDialog } from '.';

const URL_ = 'https://radicle.example.com/plan/abc';

/** The dialog over the cached view, as the page has it. */
function setup(view: PlanView) {
  let refresh: (next: PlanView) => void = () => {};
  function Page() {
    const [shown, setShown] = useState(view);
    refresh = setShown;
    return <ShareViewDialog view={shown} onClose={() => {}} />;
  }
  const answer = (change: Partial<PlanView>) => {
    view = { ...view, ...change };
    queueMicrotask(() => refresh(view));
    return { status: 200, body: view };
  };
  const calls = mockFetch({
    'GET /api/v1/planning/people': {
      status: 200,
      body: {
        people: [
          { handle: 'luis', display_name: 'Luis', kind: 'human' },
          { handle: 'monica', display_name: 'Mónica', kind: 'human' },
        ],
        groups: [
          { name: 'diseno', description: '' },
          { name: 'ventas', description: '' },
        ],
      },
    },
    'PUT /api/v1/planning/views/v1/shares': (_, body) => {
      const { people, groups } = body as Record<string, { name: string; can_edit: boolean }[]>;
      return answer({
        shared_with: [
          ...groups!.map((g) => ({ ...g, kind: 'group' as const, label: g.name })),
          ...people!.map((p) => ({ ...p, kind: 'user' as const, label: 'Mónica' })),
        ],
      });
    },
    'POST /api/v1/planning/views/v1/link': () =>
      answer({
        public_link: { url: URL_, left_out: ['VG'], created_at: '2026-12-23T10:00:00Z' },
      }),
    'DELETE /api/v1/planning/views/v1/link': () => answer({ public_link: null }),
  });
  renderWithProviders(<Page />, makeClient());
  return (method: string) => calls.filter((c) => c.method === method).map((c) => c.body);
}

afterEach(() => vi.restoreAllMocks());

describe('ShareViewDialog', () => {
  it('adds a person, lets them edit and stops sharing with a group', async () => {
    const sent = setup(planView());
    const picker = await screen.findByLabelText('Person or group');
    const monica = await screen.findByRole('option', { name: 'Mónica' });
    // Whoever made it and whoever already has it aren't offered again.
    expect([...picker.querySelectorAll('optgroup option')].map((o) => o.textContent)).toEqual([
      'Mónica',
      'ventas',
    ]);
    fireEvent.change(picker, { target: { value: (monica as HTMLOptionElement).value } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    const level = await screen.findByLabelText('What Mónica can do');
    fireEvent.change(level, { target: { value: 'edit' } });
    const group = { name: 'diseno', can_edit: false };
    await waitFor(() =>
      expect(sent('PUT')).toEqual([
        { people: [{ name: 'monica', can_edit: false }], groups: [group] },
        { people: [{ name: 'monica', can_edit: true }], groups: [group] },
      ]),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Stop sharing with diseno' }));
    await waitFor(() => expect(screen.queryByLabelText('What diseno can do')).toBeNull());
    expect(sent('PUT')[2]).toEqual({ people: [{ name: 'monica', can_edit: true }], groups: [] });
  });

  it('opens a public link, says what it leaves out, copies it and revokes it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const sent = setup(planView());
    fireEvent.click(await screen.findByRole('switch', { name: /Public read-only link/ }));
    expect(await screen.findByDisplayValue(URL_)).toBeInTheDocument();
    expect(screen.getByText(/The link doesn't show VG/)).toBeInTheDocument();
    expect(screen.queryByText(/only on this computer/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith(URL_);
    fireEvent.click(screen.getByRole('button', { name: 'Revoke' }));
    await waitFor(() => expect(screen.queryByDisplayValue(URL_)).toBeNull());
    expect(sent('DELETE')).toHaveLength(1);
  });

  it('says that the link of a Radicle on this computer opens only here', async () => {
    const url = 'http://127.0.0.1:47800/plan/abc';
    setup(planView({ public_link: { url, left_out: [], created_at: '2026-12-23T10:00:00Z' } }));
    expect(await screen.findByText(/opens only on this computer/)).toBeInTheDocument();
  });

  it('gives whoever did not make it only the files', async () => {
    const saved = vi.spyOn(text, 'saveFile').mockImplementation(() => {});
    setup(
      planView({
        mine: false,
        owner: { handle: 'monica', display_name: 'Mónica', kind: 'human' },
      }),
    );
    expect(await screen.findByText(/Only Mónica, who made it/)).toBeInTheDocument();
    expect(screen.queryByRole('switch')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'CSV' }));
    expect(saved).toHaveBeenCalledWith(expect.any(Blob), 'Plan Q1.csv');
    // A browser that can't draw it says so instead of failing in silence.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    fireEvent.click(screen.getByRole('button', { name: 'Image' }));
    expect(await screen.findByText(/image couldn't be made/)).toBeInTheDocument();
  });
});
