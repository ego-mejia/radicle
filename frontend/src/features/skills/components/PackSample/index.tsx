import { useTranslation } from 'react-i18next';
import { Modal } from '../../../../components/ui/Modal';
import type { SkillPack } from '../../../../services/api/skillPacks';
import { SAMPLES } from '../../lib/packs';
import { PhoneDrawing } from './components/PhoneDrawing';
import * as S from './style';

/** What changes with one skill of the package: the same request, without it and with it. */
export function PackSample({ pack, onClose }: { pack: SkillPack; onClose: () => void }) {
  const { t } = useTranslation();
  const sample = SAMPLES[pack.id];
  if (!sample) return null;
  const text = (part: string) => t(`skills.packs.sample.text.${pack.id}.${part}`);
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('skills.packs.sample.title', { name: pack.name })}
      width={760}
    >
      <S.Ask>
        <small>{t('skills.packs.sample.ask')}</small>
        <p>{text('ask')}</p>
      </S.Ask>
      <S.Sides>
        <S.Side aria-label={t('skills.packs.sample.without')}>
          <small>{t('skills.packs.sample.without')}</small>
          {sample.look === 'phone' && <PhoneDrawing broken />}
          <p>{text('without')}</p>
        </S.Side>
        <S.Side $good aria-label={t('skills.packs.sample.with', { skill: sample.skill })}>
          <small>{t('skills.packs.sample.with', { skill: sample.skill })}</small>
          {sample.look === 'phone' && <PhoneDrawing />}
          <S.Text $code={sample.look === 'code'}>{text('with')}</S.Text>
          {sample.look === 'code' && <p>{text('why')}</p>}
        </S.Side>
      </S.Sides>
      <S.Fine>{t('skills.packs.sample.fine')}</S.Fine>
    </Modal>
  );
}
