import { Package } from 'lucide-react';
import type { SkillPack } from '../../../../services/api/skillPacks';
import { packPicture } from '../../lib/packs';
import * as S from './style';

/** The package's owner as they look on GitHub. */
export function PackPicture({ pack, size = 44 }: { pack: SkillPack; size?: number }) {
  const src = packPicture(pack);
  return (
    <S.Picture $size={size} aria-hidden>
      {src ? <img src={src} alt="" width={size} height={size} /> : <Package />}
    </S.Picture>
  );
}
