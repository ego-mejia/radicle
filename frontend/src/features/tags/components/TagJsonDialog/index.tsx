import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { Field } from '../../../../components/ui/Field';
import { Textarea } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { useToast } from '../../../../hooks/useToast';
import { catalogJson, parseCatalog } from '../../../../lib/tagCatalog';
import type { TagEntry } from '../../../../services/api/types';
import * as S from './style';

type Props =
  | { mode: 'export'; entries: TagEntry[]; fileName: string; onClose: () => void }
  | { mode: 'import'; onImport: (entries: TagEntry[]) => void; onClose: () => void };

/** Copy or download the catalog as JSON, or paste or upload one to import. */
export function TagJsonDialog(props: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const json = props.mode === 'export' ? catalogJson(props.entries) : '';

  const download = () => {
    if (props.mode !== 'export') return;
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `tags-${props.fileName}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const submit = () => {
    if (props.mode !== 'import') return;
    const parsed = parseCatalog(text);
    if (Array.isArray(parsed)) props.onImport(parsed);
    else setError(t(`tagCatalog.errors.${parsed.code}`, { n: (parsed.index ?? 0) + 1 }));
  };

  const footer =
    props.mode === 'export' ? (
      <>
        <Button
          onClick={() =>
            void navigator.clipboard?.writeText(json).then(() => toast(t('common.copied')))
          }
        >
          {t('common.copy')}
        </Button>
        <Button variant="primary" onClick={download}>
          {t('tagCatalog.download')}
        </Button>
      </>
    ) : (
      <>
        <Button onClick={props.onClose}>{t('common.cancel')}</Button>
        <Button variant="primary" disabled={!text.trim()} onClick={submit}>
          {t('tagCatalog.importAction')}
        </Button>
      </>
    );

  return (
    <Modal
      open
      width={640}
      onOpenChange={(open) => !open && props.onClose()}
      title={props.mode === 'export' ? t('tagCatalog.exportTitle') : t('tagCatalog.importTitle')}
      footer={footer}
    >
      {props.mode === 'export' ? (
        <>
          <S.Code>{json}</S.Code>
          <S.Hint>{t('tagCatalog.exportHint')}</S.Hint>
        </>
      ) : (
        <>
          <Field label={t('tagCatalog.json')} error={error} hint={t('tagCatalog.importHint')}>
            <Textarea
              value={text}
              rows={10}
              spellCheck={false}
              onChange={(e) => {
                setText(e.target.value);
                setError(null);
              }}
              placeholder='[{"tag": "quick-fix", "description": "...", "rules": ["..."]}]'
            />
          </Field>
          <S.File>
            {t('tagCatalog.file')}
            <input
              type="file"
              accept="application/json,.json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void file.text().then(setText);
              }}
            />
          </S.File>
        </>
      )}
    </Modal>
  );
}
