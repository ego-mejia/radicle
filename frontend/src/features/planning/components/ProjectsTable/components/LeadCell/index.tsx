import { useTranslation } from 'react-i18next';
import { Avatar } from '../../../../../../components/ui/Avatar';
import type { Lead } from '../../../../lib/table';
import { Person } from '../../style';
import * as S from './style';

type Props = {
  project: string;
  lead: Lead | null;
  people: Lead[];
  onChange: (handle: string | null) => void;
};

/** Who leads the project, picked from the people of your projects. */
export function LeadCell({ project, lead, people, onChange }: Props) {
  const { t } = useTranslation();
  const known = !lead || people.some((p) => p.handle === lead.handle) ? people : [lead, ...people];
  return (
    <Person>
      {lead && <Avatar handle={lead.handle} name={lead.display_name} kind={lead.kind} />}
      <S.Select
        $empty={!lead}
        aria-label={t('planning.table.edit.lead', { project })}
        value={lead?.handle ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
      >
        <option value="">{t('planning.table.noLead')}</option>
        {known.map((p) => (
          <option key={p.handle} value={p.handle}>
            {p.display_name}
          </option>
        ))}
      </S.Select>
    </Person>
  );
}
