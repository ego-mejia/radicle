import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../../../../test/renderWithProviders';
import { BlockButton } from '.';

let editor: Editor;

function setup(content: string) {
  editor = new Editor({ extensions: [StarterKit], content });
  // jsdom has no layout: give the caret and the page a place, and the editor focus.
  vi.spyOn(editor.view, 'coordsAtPos').mockReturnValue({
    top: 100,
    bottom: 120,
    left: 80,
    right: 80,
  });
  vi.spyOn(editor, 'isFocused', 'get').mockReturnValue(true);
  const box = document.createElement('div');
  box.getBoundingClientRect = () => ({ top: 0, left: 0, right: 760, bottom: 800 }) as DOMRect;
  editor.view.dom.getBoundingClientRect = () => ({ left: 60, right: 700 }) as DOMRect;
  renderWithProviders(<BlockButton editor={editor} container={{ current: box }} />);
}

afterEach(() => editor.destroy());

describe('BlockButton', () => {
  it('opens the / menu from an empty line', async () => {
    setup('<p></p>');
    const button = await screen.findByRole('button', { name: 'Insert a block (/)' });
    expect(button).toHaveStyle({ top: '110px', left: '24px' });
    fireEvent.click(button);
    expect(editor.getText()).toBe('/');
  });

  it('stays out of the way on a line with text', async () => {
    setup('<p>Hola</p>');
    await act(async () => {});
    expect(screen.queryByRole('button', { name: 'Insert a block (/)' })).not.toBeInTheDocument();
  });

  it('hides as soon as you type', async () => {
    setup('<p></p>');
    await screen.findByRole('button', { name: 'Insert a block (/)' });
    act(() => {
      editor.commands.insertContent('Hola');
    });
    expect(screen.queryByRole('button', { name: 'Insert a block (/)' })).not.toBeInTheDocument();
  });
});
