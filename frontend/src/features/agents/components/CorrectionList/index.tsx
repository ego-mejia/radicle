import { Link } from '@tanstack/react-router';
import { MessageSquareQuote, PenLine, Scissors } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { relativeTime } from '../../../../lib/format';
import type { Correction } from '../../../../services/api/corrections';
import * as S from './style';

/** What people changed in what an agent wrote: where, who, and the words before and after. */
export function CorrectionList({ items }: { items: Correction[] }) {
  const { t } = useTranslation();
  return (
    <S.List>
      {items.map((c) => (
        <li key={c.id}>
          <S.Where>
            <Link to={c.link} title={c.title}>
              {c.key ?? c.title}
            </Link>
            <span>
              @{c.by} · {relativeTime(c.at)}
            </span>
          </S.Where>
          {c.said && (
            <S.Change>
              <MessageSquareQuote aria-label={t('agents.writing.said')} />
              <p>{c.said}</p>
            </S.Change>
          )}
          {c.rewrites.map((r, i) => (
            <S.Change key={i}>
              {r.after ? (
                <PenLine aria-label={t('agents.writing.changed')} />
              ) : (
                <Scissors aria-label={t('agents.writing.took')} />
              )}
              <p>
                <del>{r.before}</del>
                {r.after && <ins>{r.after}</ins>}
              </p>
            </S.Change>
          ))}
        </li>
      ))}
    </S.List>
  );
}
