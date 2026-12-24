import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import type { BranchBase } from '../types';
import { Branches } from '.';

const bases: BranchBase[] = [
  {
    branch: 'feat/wave-1',
    detail: 'V1 · Wave 1',
    done: 1,
    total: 3,
    waiting: ['WEB-9'],
    rows: [
      {
        key: 'WEB-1',
        title: 'Pay by card',
        state: 'working',
        stage: 'dev',
        added: 1200,
        removed: 40,
        parts: [
          {
            branch: 'feat/web-1-api',
            base: 'feat/wave-1',
            title: 'The charge',
            state: 'merged',
            pull: 12,
            url: 'https://github.com/monica/shop/pull/12',
          },
          {
            branch: 'feat/web-1-form',
            base: 'feat/web-1-api',
            title: 'The form',
            state: 'working',
            stage: 'dev',
            active: true,
            ahead: 2,
            behind: 3,
            checks: 'failing',
          },
        ],
      },
    ],
  },
  {
    branch: 'main',
    done: 0,
    total: 1,
    rows: [
      {
        title: 'fix/typo',
        state: 'ready',
        stage: 'ready',
        parts: [
          {
            branch: 'fix/typo',
            base: 'main',
            title: 'fix/typo',
            state: 'ready',
            stage: 'ready',
            behind: 0,
          },
        ],
      },
    ],
  },
];

describe('Branches', () => {
  it('draws what comes from each branch, with its progress and what has none yet', async () => {
    renderWithProviders(<Branches trunk="main" bases={bases} />);
    const bar = await screen.findByRole('progressbar', { name: 'What goes into feat/wave-1' });
    expect(bar).toHaveAttribute('aria-valuenow', '1');
    expect(bar).toHaveAttribute('aria-valuemax', '3');
    expect(screen.getByText('V1 · Wave 1')).toBeInTheDocument();
    // The main branch never finishes, so it has no progress.
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    expect(screen.getByText('Straight from main')).toBeInTheDocument();
    const wave = within(screen.getByRole('list', { name: 'What goes into feat/wave-1' }));
    expect(wave.getByText('WEB-1')).toBeInTheDocument();
    expect(wave.getByText('Development')).toBeInTheDocument();
    // The branch in the row is the one that still moves.
    expect(wave.getByText('feat/web-1-form')).toBeInTheDocument();
    expect(wave.getByText(/3 behind/)).toBeInTheDocument();
    expect(screen.getByText('WEB-9')).toBeInTheDocument();
  });

  it('opens a row to show each deliverable, with what can be done with it', async () => {
    renderWithProviders(
      <Branches
        trunk="main"
        bases={bases}
        ticket={(key) => <a href={`/t/${key}`}>{key}</a>}
        extra={(part) => <button type="button">Update {part.branch}</button>}
      />,
    );
    const title = await screen.findByRole('button', { name: 'Pay by card' });
    expect(title).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(title);
    expect(title).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('The charge')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'feat/web-1-api' })).toHaveAttribute(
      'href',
      'https://github.com/monica/shop/pull/12',
    );
    expect(screen.getByText('Tests fail')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update feat/web-1-form' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'WEB-1' })).toHaveAttribute('href', '/t/WEB-1');
  });

  it('shows a branch without a ticket by its name', async () => {
    renderWithProviders(<Branches trunk="main" bases={[bases[1]!]} />);
    fireEvent.click(await screen.findByRole('button', { name: 'fix/typo' }));
    expect(screen.getByText('Up to date')).toBeInTheDocument();
    expect(screen.queryByText('Straight from main')).not.toBeInTheDocument();
  });
});
