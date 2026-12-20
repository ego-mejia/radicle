import type { Editor } from '@tiptap/core';
import { Plus } from 'lucide-react';
import { type RefObject, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as S from './style';

type Props = { editor: Editor; container: RefObject<HTMLElement | null> };
type Spot = { top: number; left: number };

/** Where the + goes: beside the empty line the cursor is on, or nowhere. */
function spotFor(editor: Editor, box: HTMLElement | null): Spot | null {
  const { $from, empty } = editor.state.selection;
  const blank = empty && $from.parent.type.name === 'paragraph' && $from.parent.content.size === 0;
  if (!box || !blank || !editor.isEditable || !editor.isFocused) return null;
  const caret = editor.view.coordsAtPos($from.pos);
  const page = box.getBoundingClientRect();
  const prose = editor.view.dom.getBoundingClientRect();
  return {
    top: (caret.top + caret.bottom) / 2 - page.top,
    // Left of the text when the window has room for it; on a phone, at the end of the line.
    left: prose.left >= 40 ? prose.left - page.left - 36 : prose.right - page.left - 28,
  };
}

/** A + on an empty line that opens the / menu: for people who don't know the slash, and a way
 * in when a keyboard makes the slash awkward. */
export function BlockButton({ editor, container }: Props) {
  const { t } = useTranslation();
  const [spot, setSpot] = useState<Spot | null>(null);

  useEffect(() => {
    const update = () => setSpot(spotFor(editor, container.current));
    update();
    editor.on('transaction', update);
    editor.on('focus', update);
    editor.on('blur', update);
    return () => {
      editor.off('transaction', update);
      editor.off('focus', update);
      editor.off('blur', update);
    };
  }, [editor, container]);

  if (!spot) return null;
  return (
    <S.Button
      type="button"
      aria-label={t('folio.editor.insertBlock')}
      title={t('folio.editor.insertBlock')}
      style={{ top: spot.top, left: spot.left }}
      // Keep the cursor in the editor: the menu opens where it is.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => editor.chain().focus().insertContent('/').run()}
    >
      <Plus aria-hidden />
    </S.Button>
  );
}
