import { useTranslation } from 'react-i18next';
import { Button } from '../../../../ui/Button';
import { BlockView } from '../../../BlockView';
import type { KitEntry } from '../../../types';
import { schemaProps } from '../../props';
import * as S from './style';

type Props = { entry: KitEntry; onClose: () => void };

/** One block of the catalog: what it is for, the fields it takes and its example drawn. */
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

      <S.Section>
        <h4>{t('blocks.catalog.fields')}</h4>
        <S.Fields>
          <thead>
            <tr>
              <th>{t('blocks.catalog.field')}</th>
              <th>{t('blocks.catalog.type')}</th>
              <th>{t('blocks.catalog.required')}</th>
            </tr>
          </thead>
          <tbody>
            {schemaProps(entry.schema).map((p) => (
              <tr key={p.name}>
                <td>
                  <code>{p.name}</code>
                </td>
                <td>
                  <code>{p.type}</code>
                </td>
                <td>{p.required ? t('blocks.catalog.yes') : '·'}</td>
              </tr>
            ))}
          </tbody>
        </S.Fields>
      </S.Section>

      <S.Section>
        <h4>{t('blocks.catalog.example')}</h4>
        <S.Preview>
          <BlockView block={entry.example} />
        </S.Preview>
        <S.Code aria-label={t('blocks.catalog.data')}>
          {JSON.stringify(entry.example, null, 2)}
        </S.Code>
      </S.Section>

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
