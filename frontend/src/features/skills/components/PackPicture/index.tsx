import { Package } from 'lucide-react';
import { packPicture } from '../../lib/packs';
import * as S from './style';

/** The package's owner as they look on GitHub. */
export function PackPicture({ id, size = 44 }: { id: string; size?: number }) {
  const src = packPicture(id);
  return (
    <S.Picture $size={size} aria-hidden>
      {src ? <img src={src} alt="" width={size} height={size} /> : <Package />}
    </S.Picture>
  );
}
