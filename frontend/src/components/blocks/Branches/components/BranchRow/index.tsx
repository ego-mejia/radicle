import { ChevronDown, GitBranch } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { TicketKey } from '../../../../ui/Badge';
import type { BranchPart, BranchRow as Row } from '../../../types';
import { StageChip } from '../StageChip';
import * as S from './style';

export type RowExtras = {
  /** The ticket's key as a link, where there is a page to open. */
  ticket?: (key: string) => ReactNode;
  /** What can be done with a branch, under its figures. */
  extra?: (part: BranchPart) => ReactNode;
};

/** A ticket and its deliverables. It opens to show each branch: where it comes from, how far it
 * is from there and its tests. */
export function BranchRow({ row, into, ticket, extra }: { row: Row; into: string } & RowExtras) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const id = useId();
  const lead = [...row.parts].reverse().find((p) => p.state !== 'merged');
  const { added = 0, removed = 0 } = row;
  const names = row.parts.map((p, i) => (p.pull ? `#${p.pull}` : String(i + 1)));

  return (
    <S.Row data-state={row.state}>
      <S.Line>
        <S.Key>
          {row.key ? (
            (ticket?.(row.key) ?? <TicketKey>{row.key}</TicketKey>)
          ) : (
            <GitBranch aria-hidden />
          )}
        </S.Key>
        <S.Name>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen(!open)}
          >
            {row.title}
            <ChevronDown aria-hidden />
          </button>
          {lead && (
            <small>
              <code>{lead.branch}</code>
              {lead.base !== into && ` · ${t('blocks.branches.from', { base: lead.base })}`}
              {!!lead.behind && (
                <em>{` · ${t('blocks.branches.behind', { count: lead.behind })}`}</em>
              )}
            </small>
          )}
        </S.Name>
        <S.Marks aria-label={t('blocks.branches.parts')}>
          {row.parts.map((part, i) => (
            <S.Mark
              key={`${part.branch}${part.pull ?? ''}`}
              $state={part.state}
              $active={!!part.active}
              title={`${part.title}: ${t(`blocks.branches.states.${part.state}`)}`}
            >
              {names[i]}
            </S.Mark>
          ))}
        </S.Marks>
        <StageChip stage={row.stage} />
        <S.Lines aria-label={t('blocks.branches.lines', { added, removed })}>
          {added + removed > 0 && (
            <>
              <b>+{added.toLocaleString()}</b> −{removed.toLocaleString()}
            </>
          )}
        </S.Lines>
      </S.Line>
      {open && (
        <S.Parts id={id}>
          {row.parts.map((part, i) => (
            <li key={`${part.branch}${part.pull ?? ''}`}>
              <S.Mark as="span" $state={part.state} $active={!!part.active} aria-hidden>
                {names[i]}
              </S.Mark>
              <S.Part>
                <S.PartTitle>
                  <b>{part.title}</b>
                  {row.parts.length > 1 && <StageChip stage={part.stage} />}
                </S.PartTitle>
                <S.Facts>
                  {part.url ? (
                    <a href={part.url} target="_blank" rel="noreferrer">
                      <code>{part.branch}</code>
                    </a>
                  ) : (
                    <code>{part.branch}</code>
                  )}
                  <span>{t('blocks.branches.from', { base: part.base })}</span>
                  {part.ahead != null && (
                    <span>{t('blocks.branches.ahead', { count: part.ahead })}</span>
                  )}
                  {part.behind != null &&
                    (part.behind ? (
                      <em>{t('blocks.branches.behind', { count: part.behind })}</em>
                    ) : (
                      <span>{t('blocks.branches.upToDate')}</span>
                    ))}
                  {part.checks && (
                    <S.Checks $checks={part.checks}>
                      {t(`blocks.branches.checks.${part.checks}`)}
                    </S.Checks>
                  )}
                </S.Facts>
                {extra?.(part)}
              </S.Part>
            </li>
          ))}
        </S.Parts>
      )}
    </S.Row>
  );
}
