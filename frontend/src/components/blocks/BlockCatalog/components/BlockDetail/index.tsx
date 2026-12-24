import { useTranslation } from 'react-i18next';
import { Button } from '../../../../ui/Button';
import { BlockView } from '../../../BlockView';
import type { KitEntry } from '../../../types';
import { BlockData } from '../BlockData';
import * as S from './style';

type Props = { entry: KitEntry; onClose: () => void };

/** One block of the catalog: what it is for, how to ask for it, drawn, and the fields it takes. */
export function BlockDetail({ entry, onClose }: Props) {
  const { t } = useTranslation();
  const name = t(`blocks.names.${entry.id}`);
  return (
    <S.Card aria-label={name}>
      <S.Head>
        <div>
          <S.Name>{name}</S.Name> <S.Id>{entry.id}</S.Id>
          <S.Group>{t(`blocks.groups.${entry.group}`)}</S.Group>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t('blocks.catalog.close')}
        </Button>
      </S.Head>
      <S.About>{t(`blocks.about.${entry.id}`)}</S.About>

      {entry.prompt && (
        <S.Section>
          <h4>{t('blocks.catalog.prompt')}</h4>
          <S.About>{entry.prompt}</S.About>
        </S.Section>
      )}

      <S.Section>
        <h4>{t(entry.live ? 'blocks.catalog.live' : 'blocks.catalog.example')}</h4>
        <S.Preview>
          <BlockView block={entry.example} />
        </S.Preview>
      </S.Section>

      <BlockData entry={entry} />

      <S.Section>
        <h4>{t('blocks.catalog.usedIn')}</h4>
        <S.Tags>
          <span>{t('blocks.catalog.docs')}</span>
          <span>{t('blocks.catalog.chat')}</span>
        </S.Tags>
      </S.Section>
    </S.Card>
  );
}
