import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../../../components/ui/Button';
import { folioKeys, type FolioSpace } from '../../../../../../services/api/folio';
import { uploadSpaceAsset, type FolioCoverIn } from '../../../../../../services/api/folioCovers';
import { patchSpace } from '../../../../../../services/api/folioSocial';
import { CoverPicker } from '../../../CoverPicker';
import * as S from './style';

/** The space admin's button to add or change the cover of the Start here card. */
export function SpaceCover({ space }: { space: FolioSpace }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const save = async (cover: FolioCoverIn | null) => {
    const updated = await patchSpace(space.key, { cover });
    client.setQueryData(folioKeys.space(space.key), updated);
  };

  return (
    <>
      <S.Corner>
        <Button size="sm" onClick={() => setOpen(true)}>
          <Image aria-hidden />
          {t(space.cover ? 'folio.covers.change' : 'folio.covers.add')}
        </Button>
      </S.Corner>
      {open && (
        <CoverPicker
          onOpenChange={setOpen}
          current={space.cover}
          onChoose={save}
          upload={(file) => uploadSpaceAsset(space.key, file)}
        />
      )}
    </>
  );
}
