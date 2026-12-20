import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Field, FormError } from '../../../../components/ui/Field';
import { Input, Select } from '../../../../components/ui/Input';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { fetchProjects, projectKeys } from '../../../../services/api/projects';
import { createSkill, skillKeys } from '../../../../services/api/skills';
import { slugify } from '../../lib/status';
import * as S from './style';

/** Name, what it does and a project: the skill starts as a v1 draft with a SKILL.md to fill in. */
export function NewSkillForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [project, setProject] = useState('');
  const { data: projects = [] } = useQuery({
    queryKey: projectKeys.list(false),
    queryFn: () => fetchProjects(),
  });
  const slug = slugify(name);
  const create = useMutation({
    mutationFn: () =>
      createSkill({
        slug,
        name: name.trim(),
        description: description.trim(),
        when_to_use: description.trim(),
        project: project || null,
        files: [
          {
            path: 'SKILL.md',
            content: t('skills.new.template', { slug, name: name.trim(), description }),
          },
        ],
      }),
    onSuccess: (skill) => {
      void queryClient.invalidateQueries({ queryKey: skillKeys.all });
      void navigate({ to: '/skills/$slug', params: { slug: skill.slug } });
    },
  });

  return (
    <S.Form
      aria-label={t('skills.new.title')}
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate();
      }}
    >
      <Field label={t('skills.new.name')} hint={slug ? `${slug}/` : t('skills.new.nameHint')}>
        <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
      </Field>
      <Field label={t('skills.new.description')}>
        <Input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t('skills.new.descriptionHint')}
          maxLength={1000}
        />
      </Field>
      <Field label={t('skills.new.project')}>
        <Select value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="">{t('skills.new.noProject')}</option>
          {projects.map((p) => (
            <option key={p.key} value={p.key}>
              {p.key} · {p.name}
            </option>
          ))}
        </Select>
      </Field>
      <S.Buttons>
        <Button onClick={onClose}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary" disabled={!slug || create.isPending}>
          {t('skills.new.create')}
        </Button>
      </S.Buttons>
      {create.error && <FormError>{errorMessage(create.error)}</FormError>}
    </S.Form>
  );
}
