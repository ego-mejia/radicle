import * as Popover from '@radix-ui/react-popover';
import { SlidersHorizontal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import * as S from '../../../list/components/FilterMenu/style';
import { COLUMNS, STATES, toggled, type Column, type State } from '../../lib/table';

type Props = {
  columns: Column[];
  states: State[];
  onChange: (change: { columns?: Column[]; states?: State[] }) => void;
};

/** Which columns show, and only the rows in some states. */
export function TableOptions({ columns, states, onChange }: Props) {
  const { t } = useTranslation();
  const label = t('planning.table.options');
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button size="sm" variant={states.length ? 'primary' : 'secondary'}>
          <SlidersHorizontal aria-hidden />
          {label}
          {states.length > 0 && <S.Badge>{states.length}</S.Badge>}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <S.Panel align="end" sideOffset={6} aria-label={label}>
          <S.Section>
            <h3>{t('planning.table.columns')}</h3>
            <S.Chips>
              {COLUMNS.map((c) => (
                <S.Chip
                  key={c}
                  type="button"
                  aria-pressed={columns.includes(c)}
                  // One column always stays: a table with only names says nothing.
                  disabled={columns.length === 1 && columns.includes(c)}
                  onClick={() => onChange({ columns: toggled(columns, c, COLUMNS) })}
                >
                  {t(`planning.table.column.${c}`)}
                </S.Chip>
              ))}
            </S.Chips>
          </S.Section>
          <S.Section>
            <h3>{t('planning.table.onlyStates')}</h3>
            <S.Chips>
              {STATES.map((s) => (
                <S.Chip
                  key={s}
                  type="button"
                  aria-pressed={states.includes(s)}
                  onClick={() => onChange({ states: toggled(states, s, STATES) })}
                >
                  {t(`planning.table.state.${s}`)}
                </S.Chip>
              ))}
            </S.Chips>
          </S.Section>
        </S.Panel>
      </Popover.Portal>
    </Popover.Root>
  );
}
