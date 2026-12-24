import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Field } from '../../../../../../../../components/ui/Field';
import { Select } from '../../../../../../../../components/ui/Input';
import { fetchProjects, projectKeys } from '../../../../../../../../services/api/projects';
import { useProject } from '../../../../../../../projects/hooks/useProject';

type Attrs = Record<string, unknown>;
type Props = { attrs: Attrs; onChange: (next: Attrs) => void };

/** Which milestone a waves block shows, and whether it shows its waves or its load. */
export function WavesFields({ attrs, onChange }: Props) {
  const { t } = useTranslation();
  const project = String(attrs.project ?? '');
  const { data } = useQuery({
    queryKey: projectKeys.list(false),
    queryFn: () => fetchProjects(false),
  });
  const { data: detail } = useProject(project);
  return (
    <>
      <Field label={t('folio.waves.project')}>
        <Select
          value={project}
          onChange={(e) => onChange({ project: e.target.value, milestone: '' })}
        >
          <option value="">{t('folio.waves.pick')}</option>
          {data?.map((p) => (
            <option key={p.key} value={p.key}>
              {p.key} · {p.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t('folio.waves.milestone')}>
        <Select
          value={String(attrs.milestone ?? '')}
          disabled={!detail}
          onChange={(e) => onChange({ milestone: e.target.value })}
        >
          <option value="">{t('folio.waves.pick')}</option>
          {detail?.milestones.map((m) => (
            <option key={m.name} value={m.name}>
              {m.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t('folio.waves.view')}>
        <Select
          value={attrs.view === 'load' ? 'load' : 'waves'}
          onChange={(e) => onChange({ view: e.target.value })}
        >
          <option value="waves">{t('folio.waves.waves')}</option>
          <option value="load">{t('folio.waves.load')}</option>
        </Select>
      </Field>
    </>
  );
}
