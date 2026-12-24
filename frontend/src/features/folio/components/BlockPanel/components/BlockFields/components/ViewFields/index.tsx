import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Field } from '../../../../../../../../components/ui/Field';
import { Select } from '../../../../../../../../components/ui/Input';
import { customViewKeys, fetchCustomViews } from '../../../../../../../../services/api/customViews';

type Attrs = Record<string, unknown>;
type Props = { attrs: Attrs; onChange: (next: Attrs) => void };

/** Which saved view a page shows, and in which range. */
export function ViewFields({ attrs, onChange }: Props) {
  const { t } = useTranslation();
  const { data } = useQuery({ queryKey: customViewKeys.list, queryFn: fetchCustomViews });
  const id = String(attrs.customView ?? '');
  const known = !id || data?.some((v) => v.id === id);
  return (
    <>
      <Field label={t('folio.savedView.view')}>
        <Select
          value={id}
          onChange={(e) =>
            onChange({
              customView: e.target.value,
              title: data?.find((v) => v.id === e.target.value)?.title ?? null,
            })
          }
        >
          <option value="">{t('folio.savedView.pick')}</option>
          {!known && <option value={id}>{String(attrs.title ?? id)}</option>}
          {data?.map((v) => (
            <option key={v.id} value={v.id}>
              {v.title}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={t('folio.savedView.range')}>
        <Select
          value={String(attrs.range ?? '')}
          onChange={(e) => onChange({ range: e.target.value || null })}
        >
          <option value="">{t('folio.savedView.default')}</option>
          <option value="week">{t('blocks.builder.ranges.week')}</option>
          <option value="month">{t('blocks.builder.ranges.month')}</option>
        </Select>
      </Field>
    </>
  );
}
