import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Segmented } from '../../../../components/ui/Segmented';
import * as S from './style';

const RULES = ['answer', 'source', 'chart', 'filler'] as const;

/** How Pixel writes: the same report of a week, loose and direct, and the rules between them. */
export function ReportStyle() {
  const { t } = useTranslation();
  const [kind, setKind] = useState<'loose' | 'direct'>('direct');
  return (
    <S.Style>
      <Segmented
        label={t('agents.reports.example')}
        value={kind}
        onChange={setKind}
        options={[
          { value: 'loose', label: t('agents.reports.loose.name') },
          { value: 'direct', label: t('agents.reports.direct.name') },
        ]}
      />
      <S.Example $direct={kind === 'direct'}>
        <b>{t(`agents.reports.${kind}.title`)}</b>
        <p>{t(`agents.reports.${kind}.text`)}</p>
        <small>{t(`agents.reports.${kind}.why`)}</small>
      </S.Example>
      <S.Rules>
        {RULES.map((rule) => (
          <li key={rule}>{t(`agents.reports.rules.${rule}`)}</li>
        ))}
      </S.Rules>
    </S.Style>
  );
}
