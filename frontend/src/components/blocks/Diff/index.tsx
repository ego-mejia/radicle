import { useTranslation } from 'react-i18next';
import { diffLines } from '../../../lib/diff';
import * as S from './style';

type Props = {
  before: string;
  after: string;
  /** What each side is, e.g. the version in use and the proposed one. */
  labels?: [string, string];
  /** Names the diff for screen readers. */
  label?: string;
};

/** One text against another, line by line (approvals, and the kit's diff block). */
export function Diff({ before, after, labels, label }: Props) {
  const { t } = useTranslation();
  const diff = (
    <S.Diff aria-label={label ?? t('blocks.diff.label')}>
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
  if (!labels) return diff;
  return (
    <S.Wrap>
      <S.Sides>
        <S.Side $kind="removed">− {labels[0]}</S.Side>
        <S.Side $kind="added">+ {labels[1]}</S.Side>
      </S.Sides>
      {diff}
    </S.Wrap>
  );
}
