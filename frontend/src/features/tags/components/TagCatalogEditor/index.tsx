import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import type { TagEntry } from '../../../../services/api/types';
import { type CatalogRow, TagCatalogTable } from '../TagCatalogTable';
import { TagEntryDialog } from '../TagEntryDialog';
import * as S from './style';

type Props = {
  /** What is shown: in a project, the template's entries and its own. */
  rows: CatalogRow[];
  /** What changes: the project's or the template's own entries. */
  own: TagEntry[];
  onChange: (own: TagEntry[]) => void;
  editable: boolean;
  /** The template a project inherits from. */
  template?: string | null;
  showTickets?: boolean;
};

type Dialog = { entry: TagEntry | null } | null;

/** The tag catalog of a project or a template, and its own entries to edit. */
export function TagCatalogEditor(props: Props) {
  const { rows, own, onChange, editable, template } = props;
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);
  const canEdit = (row: CatalogRow) => editable && row.source !== 'template';

  const save = (entry: TagEntry, original: TagEntry | null) => {
    const exists = own.some((e) => e.tag === original?.tag);
    onChange(exists ? own.map((e) => (e.tag === original?.tag ? entry : e)) : [...own, entry]);
    close();
  };

  return (
    <S.Stack>
      <S.Bar>
        {template && <Badge>{t('tagCatalog.inherited', { template })}</Badge>}
        <S.Spacer />
        {editable && (
          <Button size="sm" variant="primary" onClick={() => setDialog({ entry: null })}>
            <Plus />
            {t('tagCatalog.add')}
          </Button>
        )}
      </S.Bar>
      <S.Help>{t('tagCatalog.help')}</S.Help>
      {template && editable && <S.Help>{t('tagCatalog.templateNote')}</S.Help>}
      <TagCatalogTable
        rows={rows}
        canEdit={canEdit}
        showTickets={props.showTickets}
        onEdit={(row) => setDialog({ entry: own.find((e) => e.tag === row.tag) ?? null })}
        onRemove={(row) => onChange(own.filter((e) => e.tag !== row.tag))}
      />
      {dialog && (
        <TagEntryDialog
          entry={dialog.entry}
          taken={own.map((e) => e.tag)}
          onSave={(entry) => save(entry, dialog.entry)}
          onClose={close}
        />
      )}
    </S.Stack>
  );
}
