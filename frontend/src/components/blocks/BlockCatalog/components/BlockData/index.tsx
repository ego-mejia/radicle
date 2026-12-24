import { useTranslation } from 'react-i18next';
import type { KitEntry } from '../../../types';
import { schemaProps } from '../../props';
import * as S from '../BlockDetail/style';

/** What an agent sends for a block: the fields it takes and the data of the one drawn. */
export function BlockData({ entry }: { entry: KitEntry }) {
  const { t } = useTranslation();
  return (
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
      <S.Code aria-label={t('blocks.catalog.data')}>
        {JSON.stringify(entry.example, null, 2)}
      </S.Code>
    </S.Section>
  );
}
