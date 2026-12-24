import { Bot, Check, UserCheck, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Agent } from '../../../../services/api/agents';
import type { Skill } from '../../../../services/api/skills';
import { AgentFigure } from '../../../agents/components/AgentFigure';
import type { Stage } from '../../lib/definition';
import { portAt } from '../../lib/layout';
import type { Look } from '../../lib/progress';
import { NodeFields } from '../NodeFields';
import * as S from './style';

export type NodeProps = {
  stage: Stage;
  agents: Agent[];
  skills: Skill[];
  start: boolean;
  /** Nothing comes after it. */
  end: boolean;
  selected: boolean;
  /** A connection being drawn would land here. */
  target: boolean;
  /** Something is missing in it. */
  wrong: boolean;
  /** The ways out that already go somewhere. */
  used: string[];
  readOnly: boolean;
  /** Where a ticket that runs the flow is in this step. */
  look?: Look;
  onSelect: () => void;
  onGrab: (e: React.PointerEvent) => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
  onWire: (port: string, e: React.PointerEvent) => void;
  /** A way out pressed without drawing: a new step there. */
  onExtend: (port: string) => void;
  onPatch: (patch: Partial<Stage>, typing?: string) => void;
};

/** A step on the board, like in n8n or Langflow: its way in on the left, its ways out on the
 * right, and its own fields inside once selected. */
export function FlowNode(props: NodeProps) {
  const { stage, agents, start, end, selected, target, wrong, used, readOnly, look } = props;
  const { t } = useTranslation();
  const agent = agents.find((a) => a.handle === stage.agent);
  const several = stage.ports.out.length > 1;
  const who = agent?.display_name ?? (stage.agent ? `@${stage.agent}` : stage.role);
  return (
    <S.Node
      role="group"
      aria-label={stage.name}
      data-node={stage.key}
      style={{ left: stage.position.x, top: stage.position.y }}
      $selected={selected}
      $target={target}
      $wrong={wrong}
      $look={look}
    >
      {start && <S.Tag>{t('flows.node.start')}</S.Tag>}
      {end && <S.Tag $right>{t('flows.node.end')}</S.Tag>}
      <S.Head
        type="button"
        aria-expanded={selected}
        onClick={props.onSelect}
        onPointerDown={props.onGrab}
        onKeyDown={props.onKeyDown}
      >
        {agent ? (
          <AgentFigure color={agent.color} sprout={agent.sprout} role={agent.role} size={30} />
        ) : (
          <S.Nobody aria-hidden>
            <Bot />
          </S.Nobody>
        )}
        <S.Name>
          <b>{stage.name || t('flows.node.noName')}</b>
          <small>{who || t('flows.node.nobody')}</small>
        </S.Name>
        {stage.gate !== 'automatic' && (
          <S.Gate title={t(`flows.gate.${stage.gate}`)}>
            {stage.gate === 'human' ? <UserCheck aria-hidden /> : <Users aria-hidden />}
            <S.Hidden>{t(`flows.gate.${stage.gate}`)}</S.Hidden>
          </S.Gate>
        )}
      </S.Head>
      {look === 'done' && (
        <S.Done>
          <Check aria-hidden />
          <S.Hidden>{t('flows.live.look.done')}</S.Hidden>
        </S.Done>
      )}
      {look && look !== 'done' && !selected && (
        <S.Now $look={look}>{t(`flows.live.look.${look}`)}</S.Now>
      )}
      {several && (
        <S.Ways>
          {stage.ports.out.map((port) => (
            <li key={port}>{port}</li>
          ))}
        </S.Ways>
      )}
      <S.In aria-hidden />
      {stage.ports.out.map((port) => {
        const at = portAt(stage, port);
        const label = several
          ? t('flows.node.addAt', { name: stage.name, port })
          : t('flows.node.add', { name: stage.name });
        return (
          <S.Out
            key={port}
            type="button"
            aria-label={label}
            title={t('flows.node.wire')}
            disabled={readOnly}
            $free={!used.includes(port) && !readOnly}
            style={{ left: at.x, top: at.y }}
            onPointerDown={(e) => props.onWire(port, e)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              props.onExtend(port);
            }}
          />
        );
      })}
      {selected && (
        <NodeFields
          stage={stage}
          agents={agents}
          skills={props.skills}
          readOnly={readOnly}
          onPatch={props.onPatch}
        />
      )}
    </S.Node>
  );
}
