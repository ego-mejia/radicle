import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { FormError } from '../../../../components/ui/Field';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useMe } from '../../../../hooks/useMe';
import { useToast } from '../../../../hooks/useToast';
import { mcpSummary } from '../../../../lib/mcp';
import { adminKeys, patchUser } from '../../../../services/api/admin';
import { agentKeys, type Agent } from '../../../../services/api/agents';
import { McpToolPicker } from '../../../admin/components/McpToolPicker';
import { ViaMcp } from '../ViaMcp';
import * as S from './style';

/** The MCP tools the agent may call: admins change them, everyone else reads them. */
export function PermissionsTab({ agent }: { agent: Agent }) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [tools, setTools] = useState<string[] | null>(agent.mcp_tools);
  const save = useMutation({
    mutationFn: () => patchUser(agent.handle, { mcp_tools: tools }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: agentKeys.all });
      void queryClient.invalidateQueries({ queryKey: adminKeys.users });
      toast(t('admin.mcp.saved', { handle: agent.handle }));
    },
  });
  const changed = JSON.stringify(tools) !== JSON.stringify(agent.mcp_tools);

  return (
    <S.Wrap>
      <p>
        {mcpSummary(t, agent)}. {t('agents.permissions.help')}
        {agent.builtin && ` ${t('agents.builtinTools')}`}
      </p>
      {me.is_instance_admin ? (
        <>
          <McpToolPicker value={tools} onChange={setTools} />
          <FormError>{save.error ? errorMessage(save.error) : null}</FormError>
          <S.Save>
            <Button disabled={!changed} onClick={() => setTools(agent.mcp_tools)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              disabled={!changed || save.isPending}
              onClick={() => save.mutate()}
            >
              {t('common.save')}
            </Button>
          </S.Save>
        </>
      ) : (
        agent.mcp_tools && (
          <S.Tools aria-label={t('agents.tabs.permissions')}>
            {agent.mcp_tools.map((tool) => (
              <li key={tool}>{tool}</li>
            ))}
          </S.Tools>
        )
      )}
      <ViaMcp tools={['whoami']} />
    </S.Wrap>
  );
}
