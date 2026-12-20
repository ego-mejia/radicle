import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { FormError } from '../../../../components/ui/Field';
import { Input, Textarea } from '../../../../components/ui/Input';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import { saveSkillDraft, skillKeys, type SkillFile } from '../../../../services/api/skills';
import * as S from './style';

type Props = { slug: string; files: SkillFile[]; onClose: () => void };

/** Edit the files of the newest version and save them as a draft (a new one if it was approved). */
export function SkillEditor({ slug, files, onClose }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<SkillFile[]>(() => files.map((f) => ({ ...f })));
  const [path, setPath] = useState('SKILL.md');
  const [adding, setAdding] = useState('');
  const [note, setNote] = useState('');
  const current = draft.find((f) => f.path === path) ?? draft[0];
  const save = useMutation({
    mutationFn: () => saveSkillDraft(slug, draft, note),
    onSuccess: (v) => {
      void queryClient.invalidateQueries({ queryKey: skillKeys.all });
      toast(t('skills.edit.saved', { n: v.number }));
      onClose();
    },
  });
  const edit = (content: string) =>
    setDraft((all) => all.map((f) => (f.path === current?.path ? { ...f, content } : f)));
  const add = () => {
    const name = adding.trim();
    if (!name || draft.some((f) => f.path === name)) return;
    setDraft((all) => [...all, { path: name, content: '' }]);
    setPath(name);
    setAdding('');
  };

  return (
    <S.Editor
      aria-label={t('skills.edit.title')}
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <S.Files role="group" aria-label={t('skills.edit.files')}>
        {draft.map((f) => (
          <button
            key={f.path}
            type="button"
            aria-pressed={f.path === current?.path}
            onClick={() => setPath(f.path)}
          >
            {f.path}
          </button>
        ))}
        <S.Add>
          <Input
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
            placeholder="scripts/main.py"
            aria-label={t('skills.edit.newFile')}
          />
          <Button size="sm" onClick={add} disabled={!adding.trim()}>
            <Plus aria-hidden />
            {t('skills.edit.add')}
          </Button>
        </S.Add>
      </S.Files>
      <Textarea
        value={current?.content ?? ''}
        onChange={(e) => edit(e.target.value)}
        rows={18}
        spellCheck={false}
        aria-label={current?.path}
      />
      <S.Foot>
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          placeholder={t('skills.edit.notePlaceholder')}
          aria-label={t('skills.edit.note')}
        />
        <Button onClick={onClose}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary" disabled={save.isPending}>
          {t('skills.edit.save')}
        </Button>
      </S.Foot>
      {save.error && <FormError>{errorMessage(save.error)}</FormError>}
    </S.Editor>
  );
}
