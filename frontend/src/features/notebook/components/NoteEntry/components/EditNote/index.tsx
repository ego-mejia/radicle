import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../../../components/ui/Button';
import { Field, FormError } from '../../../../../../components/ui/Field';
import { Input, Textarea } from '../../../../../../components/ui/Input';
import { Modal } from '../../../../../../components/ui/Modal';
import { useErrorMessage } from '../../../../../../hooks/useErrorMessage';
import { notebookKeys, patchNote, type Note } from '../../../../../../services/api/notebook';

const words = (value: string, by: RegExp) =>
  value
    .split(by)
    .map((v) => v.trim())
    .filter(Boolean);

/** Edit an entry: its text, date, links, tags and the ticket it belongs to. */
export function EditNote({ note, onClose }: { note: Note; onClose: () => void }) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const client = useQueryClient();
  const [text, setText] = useState(note.text);
  const [due, setDue] = useState(note.due_date ?? '');
  const [links, setLinks] = useState(note.links.join('\n'));
  const [tags, setTags] = useState(note.tags.join(', '));
  const [ticket, setTicket] = useState(note.ticket?.key ?? '');
  const save = useMutation({
    mutationFn: () =>
      patchNote(note.id, {
        text: text.trim(),
        due_date: due || null,
        links: words(links, /\s+/),
        tags: words(tags, /,/),
        // Only when it changed: a linked ticket you can't see any more stays linked.
        ...(ticket.trim() !== (note.ticket?.key ?? '') && {
          ticket: ticket.trim().toUpperCase() || null,
        }),
      }),
    onSuccess: () => {
      onClose();
      return client.invalidateQueries({ queryKey: notebookKeys.all });
    },
  });

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('notebook.edit.title')}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            disabled={!text.trim() || save.isPending}
            onClick={() => save.mutate()}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <Field label={t('notebook.edit.text')}>
        <Textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <Field label={t('notebook.edit.due')}>
        <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      </Field>
      <Field label={t('notebook.edit.links')} hint={t('notebook.edit.linksHint')}>
        <Textarea rows={2} value={links} onChange={(e) => setLinks(e.target.value)} />
      </Field>
      <Field label={t('notebook.edit.tags')} hint={t('notebook.edit.tagsHint')}>
        <Input value={tags} onChange={(e) => setTags(e.target.value)} />
      </Field>
      <Field label={t('notebook.edit.ticket')}>
        <Input value={ticket} placeholder="PA-4" onChange={(e) => setTicket(e.target.value)} />
      </Field>
      {save.error && <FormError>{errorMessage(save.error)}</FormError>}
    </Modal>
  );
}
