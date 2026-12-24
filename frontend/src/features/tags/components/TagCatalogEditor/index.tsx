import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { type CatalogRow, TagCatalogTable } from '../TagCatalogTable';
import * as S from './style';

type Props = {
  /** What is shown: in a project, the template's entries and its own. */
  rows: CatalogRow[];
  /** The template a project inherits from. */
  template?: string | null;
  showTickets?: boolean;
};

/** The tag catalog of a project or a template. */
export function TagCatalogEditor({ rows, template, showTickets }: Props) {
  const { t } = useTranslation();
  return (
    <S.Stack>
      {template && (
        <S.Bar>
          <Badge>{t('tagCatalog.inherited', { template })}</Badge>
        </S.Bar>
      )}
      <S.Help>{t('tagCatalog.help')}</S.Help>
      <TagCatalogTable
        rows={rows}
        canEdit={() => false}
        showTickets={showTickets}
        onEdit={() => undefined}
        onRemove={() => undefined}
      />
    </S.Stack>
  );
}
