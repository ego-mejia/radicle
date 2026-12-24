import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import {
  fetchRules,
  ruleKeys,
  rulesMarkdown,
  type TeamRule,
} from '../../../../services/api/folioRules';
import { RuleText } from '../../../folio/components/RuleText';
import * as S from './style';

function RuleCard({ rule }: { rule: TeamRule }) {
  const { t } = useTranslation();
  return (
    <S.Card>
      <S.Head>
        {rule.cases.length > 0 && (
          <Badge tone="warning">{t('folio.rules.times', { count: rule.cases.length })}</Badge>
        )}
        <h3>{rule.title}</h3>
        <S.Keys>
          {rule.cases.map((c) => (
            <Link key={c.key} to="/t/$key" params={{ key: c.key }} title={c.what || c.title || ''}>
              {c.key}
            </Link>
          ))}
        </S.Keys>
      </S.Head>
      <S.Rule>
        <b>{t(rule.submission_id ? 'agents.rules.proposed' : 'agents.rules.inForce')}</b>
        <p>
          <RuleText text={rule.rule} />
        </p>
        {rule.submission_id ? (
          <Link to="/approvals">{t('agents.rules.review')}</Link>
        ) : (
          <Link to="/folio/p/$page" params={{ page: rule.node.id }}>
            {t('agents.rules.open')}
          </Link>
        )}
      </S.Rule>
    </S.Card>
  );
}

/** What Lupa does, in one project: what keeps breaking and the rule that stops it (RAD-191). */
export function RulesWork({ project, picker }: { project: string; picker: React.ReactNode }) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const { data, error } = useQuery({
    queryKey: ruleKeys.list(project),
    queryFn: () => fetchRules(project),
  });
  const copy = async (text: string, said: string) => {
    await navigator.clipboard.writeText(text);
    toast(said);
  };
  const rules = data ? [...data.waiting, ...data.items] : [];
  return (
    <>
      <S.Bar>
        {picker}
        {data && data.items.length > 0 && (
          <Button
            onClick={() => copy(rulesMarkdown(data.items), t('agents.rules.copiedRules'))}
            title={t('agents.rules.copyHint')}
          >
            <Copy aria-hidden />
            {t('agents.rules.copy')}
          </Button>
        )}
      </S.Bar>
      {error ? (
        <p role="alert">{errorMessage(error)}</p>
      ) : !data ? (
        <PageSpinner />
      ) : rules.length === 0 ? (
        <EmptyState
          plant="pot"
          title={t('agents.rules.none', { project })}
          text={t('agents.rules.noneText')}
          action={
            <Button
              onClick={() => copy(t('agents.rules.ask', { project }), t('agents.rules.copiedAsk'))}
            >
              <Copy aria-hidden />
              {t('agents.rules.copyAsk')}
            </Button>
          }
        />
      ) : (
        <S.List>
          {rules.map((r) => (
            <RuleCard key={r.submission_id ?? r.node.id} rule={r} />
          ))}
        </S.List>
      )}
    </>
  );
}
