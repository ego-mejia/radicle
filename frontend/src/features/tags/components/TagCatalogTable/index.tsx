import { Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '../../../../components/ui/Button';
import * as S from './style';

export type CatalogRow = {
  tag: string;
  description?: string;
  rules?: string[];
  /** Per rule: Radicle checks it. Only the project's catalog knows. */
  checked?: boolean[];
  source?: 'template' | 'project';
  tickets?: number;
};

type Props = {
  rows: CatalogRow[];
  canEdit: (row: CatalogRow) => boolean;
  onEdit: (row: CatalogRow) => void;
  onRemove: (row: CatalogRow) => void;
  showTickets?: boolean;
};

/** Each tag with what it means, its rules and, in a project, how many tickets use it. */
export function TagCatalogTable({ rows, canEdit, onEdit, onRemove, showTickets }: Props) {
  const { t } = useTranslation();
  if (!rows.length) return <S.Empty>{t('tagCatalog.empty')}</S.Empty>;
  return (
    <S.Table>
      <thead>
        <tr>
          <th>{t('tagCatalog.tag')}</th>
          <th>{t('tagCatalog.description')}</th>
          <th>{t('tagCatalog.rules')}</th>
          {showTickets && <S.Num as="th">{t('tagCatalog.tickets')}</S.Num>}
          <th aria-label={t('tagCatalog.actions')} />
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.tag}>
            <td>
              <S.Chip>#{row.tag}</S.Chip>
              {row.source === 'template' && <S.Source>{t('tagCatalog.fromTemplate')}</S.Source>}
            </td>
            <td>{row.description}</td>
            <td>
              <S.Rules>
                {(row.rules ?? []).map((rule, i) => (
                  <li key={`${i}-${rule}`}>
                    {rule}
                    {row.checked?.[i] && (
                      <S.Checked title={t('tagCatalog.checkedHint')}>
                        {t('tagCatalog.checked')}
                      </S.Checked>
                    )}
                  </li>
                ))}
              </S.Rules>
            </td>
            {showTickets && <S.Num>{row.tickets ?? 0}</S.Num>}
            <S.Actions>
              {canEdit(row) && (
                <>
                  <IconButton
                    label={t('tagCatalog.edit', { tag: row.tag })}
                    onClick={() => onEdit(row)}
                  >
                    <Pencil />
                  </IconButton>
                  <IconButton
                    label={t('tagCatalog.remove', { tag: row.tag })}
                    onClick={() => onRemove(row)}
                  >
                    <Trash2 />
                  </IconButton>
                </>
              )}
            </S.Actions>
          </tr>
        ))}
      </tbody>
    </S.Table>
  );
}
