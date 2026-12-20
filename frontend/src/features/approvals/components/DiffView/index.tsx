import { useTranslation } from 'react-i18next';
import { diffLines } from '../../../../lib/diff';
import * as S from './style';

/** The text in use against the proposed one, line by line. */
export function DiffView({ before, after }: { before: string; after: string }) {
  const { t } = useTranslation();
  return (
    <S.Diff aria-label={t('approvals.changes')}>
      {(before
        ? diffLines(before, after)
        : after.split('\n').map((text) => ({ kind: 'added' as const, text }))
      ).map((line, i) => (
        <S.Line key={i} $kind={line.kind}>
          <span aria-hidden>
            {line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : ' '}
          </span>
          {line.text || ' '}
        </S.Line>
      ))}
    </S.Diff>
  );
}
