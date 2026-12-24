import { useTranslation } from 'react-i18next';
import { TicketKey } from '../../ui/Badge';
import type { BranchesBlock } from '../types';
import { BranchRow, type RowExtras } from './components/BranchRow';
import * as S from './style';

type Props = Pick<BranchesBlock, 'trunk' | 'bases'> & RowExtras;

/** The branches of a repo: from the main one come the ones that gather work, like a wave's, and
 * from each of those a row per ticket with its deliverables (RAD-171). */
export function Branches({ trunk, bases, ticket, extra }: Props) {
  const { t } = useTranslation();
  return (
    <S.Root role="group" aria-label={t('blocks.branches.label')}>
      <S.Trunk>
        <S.Node />
        <code>{trunk}</code>
      </S.Trunk>
      {bases.map((base) => (
        <S.Base key={base.branch} $own={base.branch === trunk}>
          {base.branch !== trunk && (
            <S.Trunk>
              <S.Node $gathers />
              <code>{base.branch}</code>
              {base.detail && <span>{base.detail}</span>}
              {base.merged && <S.In>{t('blocks.branches.merged')}</S.In>}
            </S.Trunk>
          )}
          {base.branch === trunk && bases.length > 1 && (
            <S.Straight>{t('blocks.branches.straight', { branch: trunk })}</S.Straight>
          )}
          {!base.merged && base.branch !== trunk && base.done != null && !!base.total && (
            <S.Progress>
              <S.Bar
                role="progressbar"
                aria-label={t('blocks.branches.rowsOf', { branch: base.branch })}
                aria-valuenow={base.done}
                aria-valuemax={base.total}
              >
                <i style={{ width: `${(base.done / base.total) * 100}%` }} />
              </S.Bar>
              {t('blocks.branches.done', { done: base.done, total: base.total })}
            </S.Progress>
          )}
          <S.Rows aria-label={t('blocks.branches.rowsOf', { branch: base.branch })}>
            {base.rows.map((row) => (
              <BranchRow
                key={row.key ?? row.parts.map((p) => `${p.branch}${p.pull ?? ''}`).join()}
                row={row}
                into={base.branch}
                ticket={ticket}
                extra={extra}
              />
            ))}
          </S.Rows>
          {!!base.waiting?.length && (
            <S.Waiting>
              {t('blocks.branches.waiting')}
              {base.waiting.map((key) => (
                <span key={key}>{ticket?.(key) ?? <TicketKey>{key}</TicketKey>}</span>
              ))}
            </S.Waiting>
          )}
        </S.Base>
      ))}
    </S.Root>
  );
}
