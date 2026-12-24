import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../../../../../lib/format';
import * as S from './style';

type Props = {
  label: string;
  value: string | null;
  /** Someone typed it; otherwise it comes from the milestones and shows muted. */
  typed: boolean;
  onChange?: (day: string | null) => void;
};

/** A date that turns into a field when clicked. Clearing it goes back to the calculated one. */
export function DateCell({ label, value, typed, onChange }: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const shown = value ? formatDate(value) : t('planning.noDate');
  const hint = value && !typed ? t('planning.table.calculated') : undefined;
  if (!onChange)
    return (
      <S.Day $typed={typed} title={hint}>
        {shown}
      </S.Day>
    );
  if (draft === null)
    return (
      <S.Button
        type="button"
        $typed={typed}
        title={hint}
        aria-label={`${label}: ${shown}`}
        onClick={() => setDraft(value ?? '')}
      >
        {shown}
      </S.Button>
    );
  const done = () => {
    setDraft(null);
    if (draft !== (value ?? '')) onChange(draft || null);
  };
  return (
    <S.Field
      type="date"
      autoFocus
      aria-label={label}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={done}
      onKeyDown={(e) => {
        if (e.key === 'Enter') done();
        if (e.key === 'Escape') setDraft(null);
      }}
    />
  );
}
