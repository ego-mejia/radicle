import { useTranslation } from 'react-i18next';
import { Field } from '../../../../../../components/ui/Field';
import { Input, Select } from '../../../../../../components/ui/Input';
import type { FlowTriggerIn } from '../../../../../../services/api/flowTriggers';
import { EVERY } from '../../../../lib/causes';
import { Pair } from '../../../Inspector/style';

type Props = { wanted: FlowTriggerIn; onPatch: (change: Partial<FlowTriggerIn>) => void };

/** The days and the time it runs at, on the clock of whoever set it. */
export function ScheduleFields({ wanted, onPatch }: Props) {
  const { t } = useTranslation();
  const place = wanted.timezone?.split('/').at(-1)?.replace(/_/g, ' ');
  return (
    <Field label={t('flows.start.when')} hint={t('flows.start.zone', { place })} group>
      <Pair>
        <Select
          aria-label={t('flows.start.days')}
          value={wanted.every ?? 'mon'}
          onChange={(e) => onPatch({ every: e.target.value as FlowTriggerIn['every'] })}
        >
          {EVERY.map((every) => (
            <option key={every} value={every}>
              {t(`flows.start.every.${every}`)}
            </option>
          ))}
        </Select>
        <Input
          type="time"
          required
          aria-label={t('flows.start.time')}
          value={wanted.at ?? ''}
          onChange={(e) => onPatch({ at: e.target.value })}
        />
      </Pair>
    </Field>
  );
}
