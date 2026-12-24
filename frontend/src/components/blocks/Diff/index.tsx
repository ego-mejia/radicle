import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { diffLines, foldDiff, type DiffLine } from '../../../lib/diff';
import * as S from './style';

type Props = {
  before: string;
  after: string;
  /** What each side is, e.g. the version in use and the proposed one. */
  labels?: [string, string];
  /** Names the diff for screen readers. */
  label?: string;
  /** Leaves out what stays the same far from a change, until someone asks for it. */
  fold?: boolean;
};

/** One text against another, line by line (approvals, and the kit's diff block). */
export function Diff({ before, after, labels, label, fold = false }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<number[]>([]);
  const lines: DiffLine[] = before
    ? diffLines(before, after)
    : after.split('\n').map((text) => ({ kind: 'added', text }));
  const parts = fold ? foldDiff(lines) : [{ folded: false, lines }];
  const diff = (
    <S.Diff aria-label={label ?? t('blocks.diff.label')}>
      {parts.map((part, n) =>
        part.folded && !open.includes(n) ? (
          <S.Fold key={n} type="button" onClick={() => setOpen([...open, n])}>
            {t('blocks.diff.same', { count: part.lines.length })}
          </S.Fold>
        ) : (
          part.lines.map((line, i) => (
            <S.Line key={`${n}.${i}`} $kind={line.kind}>
              <span aria-hidden>
                {line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : ' '}
              </span>
              {line.text || ' '}
            </S.Line>
          ))
        ),
      )}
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
