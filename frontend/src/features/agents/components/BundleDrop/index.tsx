import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ImportBundle } from '../ImportBundle';
import * as S from './style';

const isBundle = (name: string) => name.toLowerCase().endsWith('.radicle');

/** Files whose type the browser does not know (a .radicle file) or a zip: maybe a bundle. */
function maybeBundle(e: DragEvent): boolean {
  return Array.from(e.dataTransfer?.items ?? []).some(
    (i) => i.kind === 'file' && (!i.type || /zip|radicle/.test(i.type)),
  );
}

const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');

/** Drop a .radicle file anywhere in the app to import it (ADR 0054). A drop that another zone
 * already took (a ticket's attachments, the editor) never gets here. */
export function BundleDrop() {
  const { t } = useTranslation();
  const [hint, setHint] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    let depth = 0;
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth += 1;
      setHint(maybeBundle(e));
    };
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setHint(false);
    };
    // Without this the browser opens a dropped file instead of letting the app have it.
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      depth = 0;
      setHint(false);
      if (e.defaultPrevented || !hasFiles(e)) return;
      e.preventDefault();
      const picked = Array.from(e.dataTransfer?.files ?? []).find((f) => isBundle(f.name));
      if (picked) setFile(picked);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, []);

  return (
    <>
      {hint && <S.Hint role="status">{t('agents.bundle.drop')}</S.Hint>}
      {file && <ImportBundle file={file} onClose={() => setFile(null)} />}
    </>
  );
}
