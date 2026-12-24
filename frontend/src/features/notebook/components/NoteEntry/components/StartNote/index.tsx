import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../../../components/ui/Button';
import { Field, FormError } from '../../../../../../components/ui/Field';
import { Input, Select } from '../../../../../../components/ui/Input';
import { Modal } from '../../../../../../components/ui/Modal';
import { useErrorMessage } from '../../../../../../hooks/useErrorMessage';
import { useToast } from '../../../../../../hooks/useToast';
import { notebookKeys, startNote, type Note } from '../../../../../../services/api/notebook';
import { fetchProject, fetchProjects, projectKeys } from '../../../../../../services/api/projects';

/** Start an entry: mark it in progress and, if you pick a project, create its ticket. */
export function StartNote({ note, onClose }: { note: Note; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const client = useQueryClient();
  const [project, setProject] = useState('');
  const [area, setArea] = useState('');
  const [type, setType] = useState<'task' | 'bug'>('task');
  const [branch, setBranch] = useState(note.branch ?? '');
  const projects = useQuery({
    queryKey: projectKeys.list(false),
    queryFn: () => fetchProjects(false),
    enabled: !note.ticket,
  });
  const detail = useQuery({
    queryKey: projectKeys.detail(project),
    queryFn: () => fetchProject(project),
    enabled: project !== '',
  });
  const start = useMutation({
    mutationFn: () =>
      startNote(note.id, {
        type,
        ...(project && { project, area }),
        ...(branch.trim() && { branch: branch.trim() }),
      }),
    onSuccess: (saved) => {
      toast(
        saved.ticket && !note.ticket
          ? t('notebook.start.created', { key: saved.ticket.key })
          : t('notebook.start.done'),
      );
      onClose();
      return client.invalidateQueries({ queryKey: notebookKeys.all });
    },
  });

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('notebook.start.title')}
      width={440}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="primary"
            disabled={start.isPending || (project !== '' && area === '')}
            onClick={() => start.mutate()}
          >
            {t(project ? 'notebook.start.withTicket' : 'notebook.start.button')}
          </Button>
        </>
      }
    >
      <p>{note.text}</p>
      {!note.ticket && (
        <Field label={t('notebook.start.project')}>
          <Select
            value={project}
            onChange={(e) => {
              setProject(e.target.value);
              setArea('');
            }}
          >
            <option value="">{t('notebook.start.noTicket')}</option>
            {projects.data?.map((p) => (
              <option key={p.key} value={p.key}>
                {p.key} · {p.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {project && (
        <>
          <Field label={t('notebook.start.area')}>
            <Select value={area} onChange={(e) => setArea(e.target.value)}>
              <option value="">{t('notebook.start.pickArea')}</option>
              {detail.data?.areas.map((a) => (
                <option key={a.name}>{a.name}</option>
              ))}
            </Select>
          </Field>
          <Field label={t('notebook.start.type')}>
            <Select value={type} onChange={(e) => setType(e.target.value as 'task' | 'bug')}>
              <option value="task">{t('notebook.start.task')}</option>
              <option value="bug">{t('notebook.start.bug')}</option>
            </Select>
          </Field>
        </>
      )}
      <Field label={t('notebook.start.branch')} hint={t('notebook.start.branchHint')}>
        <Input value={branch} onChange={(e) => setBranch(e.target.value)} />
      </Field>
      {start.error && <FormError>{errorMessage(start.error)}</FormError>}
    </Modal>
  );
}
