import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Field } from '../../../../../../components/ui/Field';
import { Select } from '../../../../../../components/ui/Input';
import { fetchProject, projectKeys } from '../../../../../../services/api/projects';

type Props = { project: string; value: string; hint?: string; onChange: (area: string) => void };

/** Where a ticket the flow creates goes. */
export function AreaField({ project, value, hint, onChange }: Props) {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: projectKeys.detail(project),
    queryFn: () => fetchProject(project),
  });
  return (
    <Field label={t('ticket.fields.area')} hint={hint}>
      <Select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('flows.start.pick')}</option>
        {data?.areas
          .filter((a) => !a.archived)
          .map((a) => (
            <option key={a.name} value={a.name}>
              {a.name}
            </option>
          ))}
      </Select>
    </Field>
  );
}
