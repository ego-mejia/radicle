import { Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { ImportBundle } from '../ImportBundle';
import * as S from './style';

/** Pick a .radicle file from another Radicle and see what it brings before importing it. */
export function ImportButton() {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  return (
    <>
      <Button onClick={() => input.current?.click()} title={t('agents.bundle.openHint')}>
        <Upload aria-hidden />
        {t('agents.bundle.open')}
      </Button>
      <S.Hidden
        ref={input}
        type="file"
        accept=".radicle"
        aria-label={t('agents.bundle.open')}
        tabIndex={-1}
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) setFile(picked);
          e.target.value = '';
        }}
      />
      {file && <ImportBundle file={file} onClose={() => setFile(null)} />}
    </>
  );
}
