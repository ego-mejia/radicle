import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import type { TeamRule } from '../../../../services/api/folioRules';
import { RuleText } from '../RuleText';
import * as S from './style';

/** A rule as a person reads it to decide: what keeps breaking and where, what to do, why, and
 * how to check it (RAD-191). */
export function RuleParts({ rule }: { rule: TeamRule }) {
  const { t } = useTranslation();
  return (
    <S.Parts>
      <S.Pattern>
        <small>{t('folio.rules.pattern')}</small>
        <b>{rule.title}</b>
        {rule.cases.length > 0 && (
          <>
            <p>{t('folio.rules.times', { count: rule.cases.length })}</p>
            <ul>
              {rule.cases.map((c) => (
                <li key={c.key}>
                  <Link to="/t/$key" params={{ key: c.key }}>
                    {c.key}
                  </Link>
                  <span>
                    <RuleText text={c.what || c.title || ''} />
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </S.Pattern>
      {(['rule', 'why', 'check'] as const).map((part) => (
        <S.Part key={part}>
          <h3>{t(`folio.rules.${part}`)}</h3>
          <p>
            <RuleText text={rule[part]} />
          </p>
        </S.Part>
      ))}
    </S.Parts>
  );
}
