import { useQuery } from '@tanstack/react-query';
import { createLink, useSearch } from '@tanstack/react-router';
import { Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ButtonLink } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { agentKeys, fetchAgents, fetchPromptVersions } from '../../../../services/api/agents';
import { AgentFigure } from '../../../agents/components/AgentFigure';
import { ViaMcp } from '../../../agents/components/ViaMcp';
import { PromptReview } from '../../../approvals/components/PromptReview';
import * as S from './style';

const PickLink = createLink(S.Pick);

/** /prompts: the prompt lab. Pick an agent; its proposed version against the one in use. */
export function PromptsView() {
  const { t } = useTranslation();
  const { agent: picked }: { agent?: string } = useSearch({ strict: false });
  const { data: agents, isPending } = useQuery({ queryKey: agentKeys.all, queryFn: fetchAgents });
  const agent =
    agents?.find((a) => a.handle === picked) ??
    agents?.find((a) => a.prompts_pending > 0) ??
    agents?.[0];
  const { data: versions } = useQuery({
    queryKey: agentKeys.prompts(agent?.handle ?? ''),
    queryFn: () => fetchPromptVersions(agent!.handle),
    enabled: !!agent,
  });

  if (isPending) return <PageSpinner />;
  const proposed = versions?.find((v) => v.status === 'proposed');
  return (
    <S.Page>
      <PageTitle title={t('prompts.title')} subtitle={t('prompts.subtitle')} />
      {!agent ? (
        <EmptyState plant="pot" title={t('agents.none')} />
      ) : (
        <>
          <S.Picks aria-label={t('prompts.agents')}>
            {agents?.map((a) => (
              <PickLink
                key={a.handle}
                to="/prompts"
                search={{ agent: a.handle }}
                aria-current={a.handle === agent.handle ? 'page' : undefined}
              >
                <AgentFigure color={a.color} size={24} />
                {a.display_name}
                {a.prompts_pending > 0 && <i aria-label={t('prompts.hasProposal')} />}
              </PickLink>
            ))}
          </S.Picks>
          {!versions ? (
            <PageSpinner />
          ) : proposed ? (
            <PromptReview
              key={`${agent.handle}:${proposed.number}`}
              handle={agent.handle}
              number={proposed.number}
              name={agent.display_name}
            />
          ) : (
            <S.Empty>
              <AgentFigure color={agent.color} size={48} />
              <p>
                {agent.prompt_in_use
                  ? t('prompts.calm', { name: agent.display_name, n: agent.prompt_in_use })
                  : t('prompts.noPrompt', { name: agent.display_name })}
              </p>
              <ButtonLink
                to="/agents/$handle"
                params={{ handle: agent.handle }}
                search={{ tab: 'prompt' }}
                variant="primary"
              >
                <Pencil aria-hidden />
                {t('agents.prompt.newVersion')}
              </ButtonLink>
            </S.Empty>
          )}
          <ViaMcp tools={['get_prompt', 'propose_prompt_version', 'approve_prompt_version']} />
        </>
      )}
    </S.Page>
  );
}
