import { Code, Database, ListChecks, Palette, PenLine, Puzzle, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Kind } from '../../lib/packs';
import * as S from './style';

const ICONS = {
  code: Code,
  plan: ListChecks,
  visual: Palette,
  write: PenLine,
  data: Database,
  security: ShieldCheck,
} as const;

/** What a skill is about: code, planning, design, writing, data or security. Nobody sorted the
 * ones that came with a link: a plain piece, without a name. */
export function KindIcon({ kind, count }: { kind: string | null; count?: number }) {
  const { t } = useTranslation();
  if (!kind)
    return (
      <S.Kind>
        <Puzzle aria-hidden />
      </S.Kind>
    );
  const known = kind in ICONS ? (kind as Kind) : 'code';
  const Icon = ICONS[known];
  const name = t(`skills.packs.kind.${known}`);
  return (
    <S.Kind role="img" aria-label={count ? `${name}: ${count}` : name} title={name}>
      <Icon aria-hidden />
      {count}
    </S.Kind>
  );
}
