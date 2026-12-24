import { useTranslation } from 'react-i18next';
import type { TimelineItem } from '../types';
import * as S from './style';

export type { TimelineItem };

/** A timeline block (Folio 3.4, kit block since RAD-177): milestones on a horizontal line
 * (vertical when the block is narrow), each with its date, its status and what it is. */
export function Timeline({ items }: { items: TimelineItem[] }) {
  const { t } = useTranslation();
  return (
    <S.Frame>
      <S.Line aria-label={t('blocks.timeline.label')}>
        {items.map((item, i) => (
          <S.Item key={i} $status={item.status}>
            <S.Dot aria-hidden />
            {item.date ? <S.Date>{item.date}</S.Date> : null}
            <S.Title>{item.title}</S.Title>
            {item.status ? (
              <S.Status $status={item.status}>{t(`blocks.timeline.${item.status}`)}</S.Status>
            ) : null}
            {item.text ? <S.Text>{item.text}</S.Text> : null}
          </S.Item>
        ))}
      </S.Line>
    </S.Frame>
  );
}
