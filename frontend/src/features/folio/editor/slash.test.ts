import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { SuggestionPluginKey } from '@tiptap/suggestion';
import { afterEach, describe, expect, it } from 'vitest';
import { SlashCommand } from './slash';

let editor: Editor;
afterEach(() => editor?.destroy());

/** Whether the / menu is open after typing `text` into an empty page. */
function opensAfter(text: string) {
  editor = new Editor({ extensions: [StarterKit, SlashCommand.configure({ items: [] })] });
  editor.commands.insertContent(text);
  return Boolean(SuggestionPluginKey.getState(editor.state)?.active);
}

describe('the / menu', () => {
  it('opens at the start of a line and after a space', () => {
    expect(opensAfter('/')).toBe(true);
    expect(opensAfter('Hola /')).toBe(true);
  });

  it('opens after the non-breaking space Safari and the Mac app type', () => {
    expect(opensAfter('Hola\u00a0/')).toBe(true);
  });

  it('opens after punctuation and opening marks', () => {
    for (const text of ['Hola./', 'Listo:/', '¿/', '(/', '“/']) expect(opensAfter(text)).toBe(true);
  });

  it('stays shut inside words, paths and dates', () => {
    for (const text of ['y/o', 'src/app', '1/2']) expect(opensAfter(text)).toBe(false);
  });
});
