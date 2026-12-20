import { ChevronDown, FileCode, FileText } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { SkillFile } from '../../../../services/api/skills';
import * as S from './style';

/** Every file but SKILL.md, folded: scripts, references and cases. */
export function SkillFiles({ files }: { files: SkillFile[] }) {
  const { t } = useTranslation();
  return (
    <S.List>
      {files.map((file) => (
        <details key={file.path}>
          <summary>
            {file.path.endsWith('.py') ? <FileCode aria-hidden /> : <FileText aria-hidden />}
            <code>{file.path}</code>
            <small>{t('skills.lines', { count: file.content.split('\n').length })}</small>
            <ChevronDown aria-hidden />
          </summary>
          <pre>{file.content}</pre>
        </details>
      ))}
    </S.List>
  );
}
