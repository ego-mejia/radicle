import { useTranslation } from 'react-i18next';
import { Group } from '../../../../components/ui/Segmented/style';
import type { PackSkill } from '../../../../services/api/skillPacks';
import { kindsOf, type Kind } from '../../lib/packs';
import { KindIcon } from '../KindIcon';

type Props = { skills: PackSkill[]; value: Kind | null; onChange: (kind: Kind | null) => void };

/** Only the skills of one kind; nothing to filter when they are all the same. */
export function KindFilter({ skills, value, onChange }: Props) {
  const { t } = useTranslation();
  const kinds = kindsOf(skills);
  if (kinds.length < 2) return null;
  return (
    <Group role="group" aria-label={t('skills.packs.kind.filter')}>
      <button type="button" aria-pressed={!value} onClick={() => onChange(null)}>
        {t('skills.filter.all')}
      </button>
      {kinds.map(({ kind, count }) => (
        <button
          key={kind}
          type="button"
          aria-pressed={value === kind}
          onClick={() => onChange(value === kind ? null : kind)}
        >
          <KindIcon kind={kind} count={count} />
        </button>
      ))}
    </Group>
  );
}
