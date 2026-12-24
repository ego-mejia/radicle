import { useQuery } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeClient, ME, mockFetch, renderWithProviders } from '../test/renderWithProviders';
import { notebookKeys } from '../services/api/notebook';
import { useTimeZone } from './useTimeZone';

function Shell() {
  useTimeZone();
  return <p>shell</p>;
}

const HERE = 'America/Mexico_City';

function setup(saved: string | null, status = 200) {
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({
    timeZone: HERE,
  } as Intl.ResolvedDateTimeFormatOptions);
  const calls = mockFetch({
    'PATCH /api/v1/me': { status, body: { ...ME, timezone: HERE } },
  });
  renderWithProviders(<Shell />, makeClient({ ...ME, timezone: saved }));
  return () => calls.filter((c) => c.method === 'PATCH');
}

describe('useTimeZone', () => {
  afterEach(() => void vi.restoreAllMocks());

  it('saves this browser zone once when the server has another', async () => {
    const saves = setup(null);
    await waitFor(() => expect(saves()).toHaveLength(1));
    expect(saves()[0]?.body).toEqual({ timezone: HERE });
    await new Promise((r) => setTimeout(r, 50));
    expect(saves()).toHaveLength(1);
  });

  it('saves nothing when they match', async () => {
    const saves = setup(HERE);
    expect(await screen.findByText('shell')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(saves()).toHaveLength(0);
  });

  it('stays quiet when it cannot save', async () => {
    const refused = setup(null, 500);
    await waitFor(() => expect(refused()).toHaveLength(1));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('asks for the notebook again when the first answer was on its way', async () => {
    setup(null);
    const answers = [
      () => new Promise<string>((r) => setTimeout(() => r('counted in UTC'), 150)),
      () => Promise.resolve('counted here'),
    ];
    let asked = 0;
    function Notebook() {
      useTimeZone();
      const { data } = useQuery({
        queryKey: notebookKeys.summary('en'),
        queryFn: () => answers[Math.min(asked++, 1)]!(),
      });
      return <p>{data ?? 'loading'}</p>;
    }
    renderWithProviders(<Notebook />, makeClient({ ...ME, timezone: null }));
    expect(await screen.findByText('counted here')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 200));
    expect(screen.queryByText('counted in UTC')).not.toBeInTheDocument();
  });
});
