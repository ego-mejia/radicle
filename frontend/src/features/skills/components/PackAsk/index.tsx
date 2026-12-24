import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import type { PackSkill, SkillPack } from '../../../../services/api/skillPacks';
import { doubtsOf, isRisky } from '../../lib/packs';
import * as S from './style';

type Props = {
  pack: SkillPack;
  skills: PackSkill[];
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/** Before installing what nobody can vouch for: why, and only then yes. */
export function PackAsk({ pack, skills, open, onCancel, onConfirm }: Props) {
  const { t } = useTranslation();
  const risky = skills.filter((s) => isRisky(s.risk)).map((s) => s.slug);
  return (
    <ConfirmDialog
      open={open}
      title={t('skills.link.ask.title', { count: skills.length })}
      message={t('skills.link.ask.message', { repo: pack.repo })}
      confirmLabel={t('skills.link.ask.confirm')}
      onCancel={onCancel}
      onConfirm={onConfirm}
    >
      <S.Why>
        {doubtsOf(pack, skills).map((doubt) => (
          <li key={doubt}>
            {t(`skills.link.ask.${doubt}`, {
              count: risky.length,
              skills: risky.slice(0, 5).join(', '),
            })}
          </li>
        ))}
      </S.Why>
    </ConfirmDialog>
  );
}
