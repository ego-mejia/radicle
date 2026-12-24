import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CalendarClock,
  Check,
  ChevronDown,
  ImagePlus,
  Pencil,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton } from '../../../../components/ui/Button';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { FormError } from '../../../../components/ui/Field';
import { Menu } from '../../../../components/ui/Menu';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import {
  addNoteImage,
  closeNote,
  deleteNote,
  notebookKeys,
  patchNote,
  reopenNote,
  type Note,
} from '../../../../services/api/notebook';
import { addDays, nextMonday, shortDay } from '../../lib/groups';
import { localDay } from '../../../../lib/format';
import { NoteRow } from '../NoteRow';
import { EditNote } from './components/EditNote';
import { StartNote } from './components/StartNote';
import * as S from './style';

/** An entry and what you can do with it: validate, start, postpone, edit, add an image or
 * delete; a closed one goes back to Pending. */
export function NoteEntry({ note, today }: { note: Note; today: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? 'en';
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [dialog, setDialog] = useState<'start' | 'edit' | 'delete' | null>(null);
  const closed = note.closed_at !== null;
  const run = useMutation({
    mutationFn: ({ work }: { work: () => Promise<unknown>; done?: string }) => work(),
    onSuccess: (_, { done }) => {
      if (done) toast(done);
      return client.invalidateQueries({ queryKey: notebookKeys.all });
    },
  });
  const validate = () =>
    run.mutate({ work: () => closeNote(note.id), done: t('notebook.validated') });
  const postpone = (day: string | null) =>
    run.mutate({
      work: () => patchNote(note.id, { due_date: day }),
      done: day ? t('notebook.postponed', { day: shortDay(day, lang) }) : t('notebook.undated'),
    });
  const pickImage = (file: File | undefined) =>
    file && run.mutate({ work: () => addNoteImage(note.id, file) });

  return (
    <S.Item>
      <S.Check
        type="button"
        $done={closed}
        disabled={closed || run.isPending}
        aria-label={t(closed ? 'notebook.isClosed' : 'notebook.validate')}
        title={t(closed ? 'notebook.isClosed' : 'notebook.validate')}
        onClick={validate}
      >
        <Check aria-hidden />
      </S.Check>
      <NoteRow note={note} today={today}>
        {open && (
          <S.Panel>
            <S.Source>
              {t(note.source ? 'notebook.saidOn' : 'notebook.writtenOn', {
                day: shortDay(localDay(note.created_at), lang),
              })}
              {note.source && <q>{note.source}</q>}
            </S.Source>
            <S.Actions>
              {closed ? (
                <Button
                  size="sm"
                  disabled={run.isPending}
                  onClick={() =>
                    run.mutate({ work: () => reopenNote(note.id), done: t('notebook.reopened') })
                  }
                >
                  <RotateCcw aria-hidden />
                  {t('notebook.reopen')}
                </Button>
              ) : (
                <>
                  {!note.started_at && (
                    <Button size="sm" variant="primary" onClick={() => setDialog('start')}>
                      <Play aria-hidden />
                      {t('notebook.start.button')}
                    </Button>
                  )}
                  <Menu
                    trigger={
                      <Button size="sm">
                        <CalendarClock aria-hidden />
                        {t('notebook.postpone')}
                      </Button>
                    }
                    items={[
                      {
                        key: 'tomorrow',
                        label: t('notebook.due.tomorrow'),
                        onSelect: () => postpone(addDays(today, 1)),
                      },
                      {
                        key: 'monday',
                        label: shortDay(nextMonday(today), lang),
                        onSelect: () => postpone(nextMonday(today)),
                      },
                      {
                        key: 'none',
                        label: t('notebook.due.none'),
                        onSelect: () => postpone(null),
                      },
                    ]}
                  />
                </>
              )}
              <Button size="sm" onClick={() => setDialog('edit')}>
                <Pencil aria-hidden />
                {t('common.edit')}
              </Button>
              <S.Upload>
                <ImagePlus aria-hidden />
                {t('notebook.addImage')}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(e) => pickImage(e.target.files?.[0])}
                />
              </S.Upload>
              <IconButton label={t('common.delete')} onClick={() => setDialog('delete')}>
                <Trash2 />
              </IconButton>
            </S.Actions>
          </S.Panel>
        )}
        {run.error && <FormError>{errorMessage(run.error)}</FormError>}
      </NoteRow>
      <S.Toggle
        type="button"
        aria-expanded={open}
        aria-label={t('notebook.options', { text: note.text })}
        onClick={() => setOpen(!open)}
      >
        <ChevronDown aria-hidden />
      </S.Toggle>
      {dialog === 'start' && <StartNote note={note} onClose={() => setDialog(null)} />}
      {dialog === 'edit' && <EditNote note={note} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={dialog === 'delete'}
        title={t('notebook.delete.title')}
        message={t('notebook.delete.message', { text: note.text })}
        confirmLabel={t('common.delete')}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          setDialog(null);
          run.mutate({ work: () => deleteNote(note.id), done: t('notebook.deleted') });
        }}
      />
    </S.Item>
  );
}
