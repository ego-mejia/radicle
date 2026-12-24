import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Field } from '../../../../components/ui/Field';
import { Input, Textarea } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { normalizeTag, rulesFromText } from '../../../../lib/tagCatalog';
import type { TagEntry } from '../../../../services/api/types';
import * as S from './style';

type Props = {
  /** The entry to edit; null for a new one. */
  entry: TagEntry | null;
  /** Tags already in the catalog, which a new name cannot take. */
  taken: string[];
  onSave: (entry: TagEntry) => void;
  onClose: () => void;
};

/** Name, description and rules of one tag. Rules go one per line. */
export function TagEntryDialog({ entry, taken, onSave, onClose }: Props) {
  const { t } = useTranslation();
  const [tag, setTag] = useState(entry?.tag ?? '');
  const [description, setDescription] = useState(entry?.description ?? '');
  const [rules, setRules] = useState((entry?.rules ?? []).join('\n'));
  const name = normalizeTag(tag);
  const clash = name !== entry?.tag && taken.includes(name);
  const save = () => {
    if (!name || clash) return;
    onSave({ tag: name, description: description.trim(), rules: rulesFromText(rules) });
  };
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={entry ? t('tagCatalog.editTitle') : t('tagCatalog.newTitle')}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" type="submit" form="tag-entry" disabled={!name || clash}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <S.Form
        id="tag-entry"
        aria-label={entry ? t('tagCatalog.editTitle') : t('tagCatalog.newTitle')}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field
          label={t('tagCatalog.tag')}
          error={clash ? t('tagCatalog.taken') : null}
          hint={t('tagCatalog.tagHint')}
        >
          <Input
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            placeholder="quick-fix"
            maxLength={51}
            autoFocus
          />
        </Field>
        <Field label={t('tagCatalog.description')}>
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('tagCatalog.descriptionPlaceholder')}
            maxLength={500}
          />
        </Field>
        <Field label={t('tagCatalog.rules')} hint={t('tagCatalog.rulesHint')}>
          <Textarea
            value={rules}
            rows={5}
            onChange={(e) => setRules(e.target.value)}
            placeholder={t('tagCatalog.rulesPlaceholder')}
          />
        </Field>
      </S.Form>
    </Modal>
  );
}
