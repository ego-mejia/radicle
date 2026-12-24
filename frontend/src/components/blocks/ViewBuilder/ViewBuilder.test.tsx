import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ViewBuilder } from '.';
import { PROGRESS, SPEC } from '../../../features/customViews/test/fixtures';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { pairBlocks } from '../spec';

function setup(props: Partial<React.ComponentProps<typeof ViewBuilder>> = {}) {
  const onRange = vi.fn();
  const onBlocks = vi.fn();
  renderWithProviders(
    <ViewBuilder view={PROGRESS} onRange={onRange} onBlocks={onBlocks} {...props} />,
  );
  return { user: userEvent.setup(), onRange, onBlocks };
}
const openBlocks = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(await screen.findByRole('button', { name: 'Change its blocks' }));

describe('ViewBuilder', () => {
  it('draws the blocks and asks for the other range', async () => {
    const { user, onRange } = setup();
    expect(await screen.findByRole('heading', { name: 'My progress' })).toBeInTheDocument();
    expect(screen.getByText('Ship the search')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Week' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Month' }));
    expect(onRange).toHaveBeenCalledWith('month');
  });

  it('takes out, moves and adds blocks', async () => {
    const { user, onBlocks } = setup();
    await openBlocks(user);
    const list = screen.getByRole('list', { name: 'Blocks' });
    expect(within(list).getByText('Only in week')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Take out Late' }));
    expect(onBlocks).toHaveBeenLastCalledWith([SPEC[0], SPEC[2]]);
    await user.click(screen.getByRole('button', { name: 'Move Late up' }));
    expect(onBlocks).toHaveBeenLastCalledWith([SPEC[1], SPEC[0], SPEC[2]]);
    expect(screen.getByRole('button', { name: 'Move Figures up' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Add a block' }));
    await user.click(screen.getByRole('button', { name: /^Table/ }));
    expect(onBlocks).toHaveBeenLastCalledWith([
      ...SPEC,
      { type: 'table', rows: 'assignee', columns: ['closed', 'late', 'hours'] },
    ]);
  });

  it('changes what a block asks for, and a text once you leave the field', async () => {
    const { user, onBlocks } = setup();
    await openBlocks(user);
    await user.click(screen.getByRole('button', { name: 'What Figures shows' }));
    await user.click(screen.getByRole('checkbox', { name: 'Hours' }));
    expect(onBlocks).toHaveBeenLastCalledWith([
      { type: 'tiles', metrics: ['closed', 'late', 'hours'] },
      ...SPEC.slice(1),
    ]);
    await user.click(screen.getByRole('button', { name: 'What Late shows' }));
    const query = screen.getByRole('textbox', { name: 'Tickets' });
    onBlocks.mockClear();
    await user.clear(query);
    await user.type(query, 'type = bug');
    expect(onBlocks).not.toHaveBeenCalled();
    await user.tab();
    expect(onBlocks).toHaveBeenLastCalledWith([
      SPEC[0],
      { type: 'list', title: 'Late', query: 'type = bug' },
      SPEC[2],
    ]);
    await user.selectOptions(screen.getByRole('combobox', { name: 'When it shows' }), 'month');
    expect(onBlocks.mock.lastCall![0][1]).toEqual({ ...SPEC[1], only: 'month' });
  });

  it('says what is wrong next to the block, without its path', async () => {
    const { user } = setup({ error: "blocks.1.query: Unknown field 'state'." });
    expect(await screen.findByRole('alert')).toHaveTextContent(/^Unknown field 'state'\.$/);
    await openBlocks(user);
    await user.click(screen.getByRole('button', { name: 'What Late shows' }));
    const row = screen.getByRole('list', { name: 'Blocks' });
    expect(within(row).getByRole('alert')).toHaveTextContent("Unknown field 'state'.");
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('shows how it was put together, and only that to who cannot change it', async () => {
    const { user } = setup({ onBlocks: undefined });
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    await user.click(await screen.findByRole('button', { name: 'How it was put together' }));
    await user.click(screen.getByRole('button', { name: 'Copy' }));
    expect(JSON.parse(write.mock.lastCall![0])).toEqual({
      title: 'My progress',
      range: 'week',
      query: 'project = PA',
      blocks: SPEC,
    });
    await user.click(screen.getByRole('button', { name: 'See its blocks' }));
    expect(screen.getByRole('list', { name: 'Blocks' })).toHaveTextContent('Late');
    expect(screen.queryByRole('button', { name: 'Add a block' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Take out Late' })).not.toBeInTheDocument();
  });
});

describe('pairBlocks', () => {
  it('leaves without a drawing the blocks of the other range', () => {
    const month = { ...PROGRESS, range: 'month' as const, blocks: PROGRESS.blocks.slice(0, 2) };
    expect(pairBlocks(month).map((p) => p.block?.type)).toEqual(['tiles', 'list', undefined]);
  });
});
