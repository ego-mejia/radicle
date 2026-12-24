import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { FileText, ListChecks, type LucideIcon, Pencil, Power, Puzzle, Sprout } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { relativeTime } from '../../../../lib/format';
import { type AgentChange, agentKeys, fetchAgentHistory } from '../../../../services/api/agents';
import { ViaMcp } from '../ViaMcp';
import * as S from './style';

const ICONS: Record<string, LucideIcon> = {
  skill: Puzzle,
  prompt: FileText,
  task: ListChecks,
  turned: Power,
  updated: Pencil,
};

function Row({ change }: { change: AgentChange }) {
  const { t } = useTranslation();
  const Icon = ICONS[change.what.split('_')[0]!] ?? Sprout;
  const parts = change.parts.map((part) => t(`agents.history.parts.${part}`)).join(', ');
  return (
    <li>
      <Icon aria-hidden />
      <span>
        {t(`agents.history.${change.what}`, { version: change.version, task: change.task, parts })}{' '}
        {change.skill && (
          <Link to="/skills/$slug" params={{ slug: change.skill }}>
            {change.skill}
          </Link>
        )}
      </span>
      <small>
        {change.by ? `@${change.by}` : 'Radicle'} · {relativeTime(change.at)}
      </small>
    </li>
  );
}

/** What changed in the agent and who did it, newest first (RAD-208). */
export function HistoryTab({ handle }: { handle: string }) {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: agentKeys.history(handle),
    queryFn: () => fetchAgentHistory(handle),
  });
  if (!data) return <PageSpinner />;
  if (data.length === 0) return <EmptyState plant="pot" title={t('agents.history.none')} />;
  return (
    <S.History>
      <ul>
        {data.map((change) => (
          <Row key={change.id} change={change} />
        ))}
      </ul>
      <ViaMcp tools={['get_agent_history']} />
    </S.History>
  );
}
