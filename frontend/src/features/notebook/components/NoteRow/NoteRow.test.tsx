import { cleanup, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Note } from '../../../../services/api/notebook';
import { renderWithProviders } from '../../../../test/renderWithProviders';
import { note } from '../../lib/fixtures';
import { NoteRow } from '.';

const TODAY = '2026-12-22';

describe('NoteRow', () => {
  it('shows the text with its date, ticket, branch, links, tags and images', async () => {
    renderWithProviders(
      <NoteRow
        today={TODAY}
        note={note({
          due_date: '2026-12-20',
          started_at: '2026-12-22T09:00:00Z',
          ticket: { key: 'PA-4', title: 'Revisar', status: 'In Review', category: 'in_progress' },
          branch: 'fix/board-ipad',
          links: ['https://www.modelcontextprotocol.io/apps'],
          tags: ['review'],
          images: [
            {
              id: 'i1',
              filename: 'captura.png',
              mime_type: 'image/png',
              width: 40,
              height: 30,
              size_bytes: 900,
              url: '/api/v1/me/notebook/n1/images/i1',
            },
          ],
        })}
      />,
    );
    expect(await screen.findByText('Revisar el PR de Mónica')).toBeInTheDocument();
    expect(screen.getByText('Was due Sun 20')).toBeInTheDocument();
    expect(screen.getByText('In progress')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PA-4 · In Review' })).toHaveAttribute(
      'href',
      '/t/PA-4',
    );
    expect(screen.getByText('fix/board-ipad')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'modelcontextprotocol.io' })).toHaveAttribute(
      'href',
      'https://www.modelcontextprotocol.io/apps',
    );
    expect(screen.getByText('#review')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'captura.png' })).toHaveAttribute(
      'src',
      '/api/v1/me/notebook/n1/images/i1',
    );
  });

  it('says today, tomorrow, no date, or when it was validated', async () => {
    const cases: [Partial<Note>, string][] = [
      [{ due_date: TODAY }, 'Today'],
      [{ due_date: '2026-12-23' }, 'Tomorrow'],
      [{ due_date: '2026-12-25' }, 'Fri 25'],
      [{}, 'No date'],
      [{ due_date: '2026-12-20', closed_at: '2026-12-21T12:00:00' }, 'Validated yesterday'],
    ];
    for (const [over, text] of cases) {
      renderWithProviders(<NoteRow today={TODAY} note={note(over)} />);
      expect(await screen.findByText(text)).toBeInTheDocument();
      cleanup();
    }
  });
});
