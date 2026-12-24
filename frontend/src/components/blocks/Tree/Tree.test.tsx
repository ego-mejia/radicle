import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { Tree } from '.';

describe('Tree', () => {
  it('nests each node under its parent', async () => {
    const root = {
      label: 'Views in the chat',
      key: 'RAD-120',
      children: [{ label: 'Block kit', key: 'RAD-121', status: 'Done', children: [] }],
    };
    renderWithProviders(<Tree root={root} />);
    const tree = await screen.findByRole('list', { name: 'Tree' });
    const [epic, child] = within(tree).getAllByRole('listitem');
    expect(epic).toHaveTextContent('RAD-120Views in the chat');
    expect(within(epic as HTMLElement).getByRole('list')).toContainElement(child as HTMLElement);
    expect(child).toHaveTextContent('RAD-121Block kitDone');
  });
});
