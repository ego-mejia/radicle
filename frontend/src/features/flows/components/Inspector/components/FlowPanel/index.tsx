import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../../../components/ui/Badge';
import { relativeTime } from '../../../../../../lib/format';
import type { FlowDetail } from '../../../../../../services/api/flows';
import type { Problem } from '../../../../lib/check';
import { stageOf, type Definition } from '../../../../lib/definition';
import type { Selection } from '../../../FlowBoard';
import * as S from '../../style';
import * as F from './style';

type Props = {
  flow: FlowDetail;
  definition: Definition;
  problems: Problem[];
  onSelect: (s: Selection) => void;
};

/** The flow itself: what it still needs, and its versions. */
export function FlowPanel({ flow, definition, problems, onSelect }: Props) {
  const { t } = useTranslation();
  return (
    <>
      {flow.description && <S.Muted>{flow.description}</S.Muted>}
      <S.Group>
        <h3>{t('flows.check.title')}</h3>
        {problems.length === 0 ? (
          <F.Fine>
            <CheckCircle2 aria-hidden />
            {t('flows.check.fine')}
          </F.Fine>
        ) : (
          <F.List>
            {problems.map((p, i) => {
              const text = t(`flows.check.${p.code}`, {
                name: stageOf(definition, p.stage ?? null)?.name || t('flows.node.noName'),
                what: p.what,
              });
              return (
                <li key={i}>
                  <AlertTriangle aria-hidden />
                  {p.stage ? (
                    <button type="button" onClick={() => onSelect({ stage: p.stage! })}>
                      {text}
                    </button>
                  ) : (
                    text
                  )}
                </li>
              );
            })}
          </F.List>
        )}
      </S.Group>
      <S.Group>
        <h3>{t('flows.versions.title')}</h3>
        <F.Versions>
          {flow.versions.map((v) => (
            <li key={v.number}>
              <b>v{v.number}</b>
              <Badge tone={v.number === flow.published_version ? 'accent' : 'neutral'}>
                {t(
                  v.number === flow.published_version
                    ? 'flows.versions.current'
                    : `flows.versions.${v.status}`,
                )}
              </Badge>
              <small>
                {[v.created_by && `@${v.created_by}`, relativeTime(v.published_at ?? v.created_at)]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
              {v.note && <p>{v.note}</p>}
            </li>
          ))}
        </F.Versions>
        <S.Muted>{t('flows.versions.help')}</S.Muted>
      </S.Group>
    </>
  );
}
