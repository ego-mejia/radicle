import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Field } from '../../../../../../ui/Field';
import { Input, Select, Textarea } from '../../../../../../ui/Input';
import { BY, FLOWS, METRICS, PERIODS, SPLITS, type BlockSpec } from '../../../../../spec';
import * as S from './style';

type Props = { spec: BlockSpec; onChange: (next: BlockSpec) => void };

/** Without empty values: the server takes those as left out. */
function merge(spec: BlockSpec, changes: Record<string, unknown>): BlockSpec {
  const all = Object.entries({ ...spec, ...changes });
  return Object.fromEntries(all.filter(([, v]) => v !== '' && v !== undefined)) as BlockSpec;
}

/** What one block of a view asks for. Texts are sent when the person leaves the field. */
export function BlockOptions({ spec, onChange }: Props) {
  const { t } = useTranslation();
  const set = (changes: Record<string, unknown>) => onChange(merge(spec, changes));
  const label = (group: string) => (value: string) => t(`blocks.builder.${group}.${value}`);
  const pick = (
    field: string,
    values: readonly string[],
    names: (value: string) => string,
    standard = '',
  ) => (
    <Field label={t(`blocks.builder.fields.${field}`)}>
      <Select
        value={String(spec[field] ?? standard)}
        onChange={(e) => set({ [field]: e.target.value })}
      >
        {!standard && <option value="">{t(`blocks.builder.none.${field}`)}</option>}
        {values.map((v) => (
          <option key={v} value={v}>
            {names(v)}
          </option>
        ))}
      </Select>
    </Field>
  );
  const metrics = (field: 'metrics' | 'columns', most: number) => {
    const chosen = (spec[field] as string[] | undefined) ?? [];
    return (
      <Field group label={t(`blocks.builder.fields.${field}`)}>
        <S.Checks>
          {METRICS.map((m) => {
            const on = chosen.includes(m);
            return (
              <label key={m}>
                <input
                  type="checkbox"
                  checked={on}
                  disabled={on ? chosen.length === 1 : chosen.length >= most}
                  onChange={() =>
                    set({ [field]: on ? chosen.filter((x) => x !== m) : [...chosen, m] })
                  }
                />
                {label('metrics')(m)}
              </label>
            );
          })}
        </S.Checks>
      </Field>
    );
  };
  return (
    <S.Form onSubmit={(e) => e.preventDefault()}>
      {spec.type === 'tiles' && metrics('metrics', 4)}
      {spec.type === 'table' && metrics('columns', 6)}
      {(spec.type === 'bars' || spec.type === 'line') &&
        pick('metric', FLOWS, label('metrics'), 'closed')}
      {spec.type === 'barlist' && pick('metric', METRICS, label('metrics'), 'closed')}
      {spec.type === 'bars' && pick('split', SPLITS, label('by'))}
      {spec.type === 'line' && pick('x', PERIODS, label('periods'), 'week')}
      {spec.type === 'barlist' && pick('by', BY, label('by'), 'assignee')}
      {spec.type === 'table' && pick('rows', BY, label('by'), 'assignee')}
      {spec.type === 'note' ? (
        <Text spec={spec} field="text" long required onSave={set} />
      ) : (
        spec.type !== 'tabs' && <Text spec={spec} field="title" onSave={set} />
      )}
      {['tiles', 'bars', 'line', 'barlist', 'table', 'list'].includes(spec.type) && (
        <Text spec={spec} field="query" required={spec.type === 'list'} onSave={set} />
      )}
      {pick('only', ['week', 'month'], label('only'))}
    </S.Form>
  );
}

type TextProps = {
  spec: BlockSpec;
  field: 'title' | 'text' | 'query';
  long?: boolean;
  required?: boolean;
  onSave: (changes: Record<string, unknown>) => void;
};

function Text({ spec, field, long = false, required = false, onSave }: TextProps) {
  const { t } = useTranslation();
  const saved = String(spec[field] ?? '');
  const [value, setValue] = useState(saved);
  const save = () => {
    const next = value.trim();
    if (next === saved) return;
    if (required && !next) setValue(saved);
    else onSave({ [field]: next });
  };
  const props = {
    value,
    onBlur: save,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setValue(e.target.value),
  };
  return (
    <Field
      label={t(`blocks.builder.fields.${field}`)}
      hint={field === 'query' ? t('blocks.builder.queryHint') : undefined}
    >
      {long ? (
        <Textarea rows={3} maxLength={2000} {...props} />
      ) : (
        <Input
          maxLength={field === 'title' ? 120 : 1000}
          placeholder={field === 'title' ? t('blocks.builder.titleHint') : undefined}
          onKeyDown={(e) => e.key === 'Enter' && save()}
          {...props}
        />
      )}
    </Field>
  );
}
