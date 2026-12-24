import { useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { VISUAL_ICONS } from '../icons';
import type { VisualCard } from '../types';
import { VisualsContext } from './host';
import * as S from './style';

function Card({ item }: { item: VisualCard }) {
  const { t } = useTranslation();
  const { draw, onPick, picked } = useContext(VisualsContext);
  const Icon = VISUAL_ICONS[item.kind];
  const close = item.similarity ?? null;
  const drawing = draw?.(item);
  const body = (
    <>
      <S.Stage>{drawing ?? <Icon aria-hidden />}</S.Stage>
      <S.Text>
        <b>{item.title}</b>
        {item.description && <span>{item.description}</span>}
        <S.Meta>
          <S.Kind>{t(`blocks.visuals.kinds.${item.kind}`)}</S.Kind>
          {close !== null && (
            <span title={t('blocks.visuals.similarity')}>
              {t('blocks.visuals.alike', { score: close.toFixed(2) })}
            </span>
          )}
        </S.Meta>
      </S.Text>
    </>
  );
  return onPick ? (
    <S.Pick
      type="button"
      aria-label={item.title}
      aria-pressed={picked === item.id}
      onClick={() => onPick(item)}
    >
      {body}
    </S.Pick>
  ) : (
    <S.Card>{body}</S.Card>
  );
}

/** Visuals as cards in a row to slide (RAD-204): each one drawn, with what it shows. In the
 * chat the person picks the one they meant, or none, and the agent is told. */
export function Visuals({ items }: { items: VisualCard[] }) {
  const { t } = useTranslation();
  const { onPick, onOpen, picked } = useContext(VisualsContext);
  return (
    <S.Row aria-label={t('blocks.names.visuals')} tabIndex={0}>
      {items.map((item) => (
        <li key={item.id}>
          <Card item={item} />
          {item.url && (
            <S.Open
              href={item.url}
              target="_blank"
              rel="noreferrer"
              onClick={(e) => {
                if (!onOpen) return;
                e.preventDefault();
                onOpen(item.url!);
              }}
            >
              {item.page && item.page !== item.title ? item.page : t('blocks.visuals.open')}
            </S.Open>
          )}
        </li>
      ))}
      {onPick && (
        <li data-none="">
          <S.None type="button" aria-pressed={picked === 'none'} onClick={() => onPick(null)}>
            {t('blocks.visuals.none')}
          </S.None>
        </li>
      )}
    </S.Row>
  );
}
