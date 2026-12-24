import { useBlocker } from '@tanstack/react-router';
import { Copy, LayoutGrid, Redo2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton } from '../../../../components/ui/Button';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { typingIn } from '../../../../hooks/useHotkey';
import { useToast } from '../../../../hooks/useToast';
import type { Agent } from '../../../../services/api/agents';
import type { FlowDetail } from '../../../../services/api/flows';
import type { FlowTrigger } from '../../../../services/api/flowTriggers';
import type { Skill } from '../../../../services/api/skills';
import { useFlowDraft } from '../../hooks/useFlowDraft';
import { useWords } from '../../hooks/useWords';
import { addAfter, dropBlock, duplicate, extend, type Block } from '../../lib/blocks';
import { check } from '../../lib/check';
import {
  connect,
  disconnect,
  removeStage,
  stageOf,
  waysOut,
  type Definition,
} from '../../lib/definition';
import { arrange } from '../../lib/layout';
import { AskClaude } from '../AskClaude';
import { FlowBoard, type Selection } from '../FlowBoard';
import { Inspector } from '../Inspector';
import { FlowPanel } from '../Inspector/components/FlowPanel';
import { Palette } from '../Palette';
import { StartPanel } from '../StartPanel';
import { EditorHead } from './components/EditorHead';
import * as S from './style';

type Props = {
  flow: FlowDetail;
  project?: string;
  agents: Agent[];
  skills: Skill[];
  canEdit: boolean;
  canPublish: boolean;
  /** What starts it in the project, and whether this person says so (RAD-197). */
  trigger?: FlowTrigger;
  canStart: boolean;
  /** Makes the project's own copy of the template on screen. */
  onCopy?: () => void;
};

/** The flow editor (RAD-115): the board, its palette, the side panel and the draft that
 * saves by itself. Radicle keeps the flow; the person's own Claude follows it. */
export function FlowEditor(props: Props) {
  const { flow, project, agents, skills, canEdit, canPublish, onCopy } = props;
  const { t } = useTranslation();
  const toast = useToast();
  const words = useWords();
  const [selection, setSelection] = useState<Selection>(null);
  const problemsOf = useCallback(
    (d: Definition) =>
      check(d, { agents: agents.map((a) => a.handle), skills: skills.map((s) => s.slug) }),
    [agents, skills],
  );
  const onOutside = useCallback(() => {
    setSelection(null);
    toast(t('flows.changed'));
  }, [toast, t]);
  const draft = useFlowDraft({
    flow,
    project,
    canEdit,
    ready: (d) => !problemsOf(d).some((p) => p.blocks),
    onOutside,
  });
  const { now, change, undo, redo } = draft;
  const problems = useMemo(() => problemsOf(now), [problemsOf, now]);
  const stuck = draft.dirty && problems.some((p) => p.blocks);
  const blocker = useBlocker({
    shouldBlockFn: () => stuck,
    enableBeforeUnload: () => draft.dirty,
    withResolver: true,
  });

  useEffect(() => {
    if (!canEdit) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || typingIn(e.target)) return;
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canEdit, undo, redo]);

  // An undo or a change from outside may take away what was chosen.
  const chosen: Selection =
    selection &&
    ('start' in selection ||
      ('stage' in selection ? stageOf(now, selection.stage) : now.edges[selection.edge]))
      ? selection
      : null;
  const put = (added: { definition: Definition; key: string }) => {
    change(() => added.definition);
    setSelection({ stage: added.key });
  };
  const add = (block: Block) => {
    const end = now.stages.filter((s) => !waysOut(now, s.key).length).at(-1);
    const after = chosen && 'stage' in chosen ? chosen.stage : (end?.key ?? now.start);
    put(addAfter(now, block, words, after));
  };
  const remove = (what: Selection) => {
    if (!what || 'start' in what) return;
    change((d) => ('stage' in what ? removeStage(d, what.stage) : disconnect(d, what.edge)));
    setSelection(null);
  };
  const grow = (from: string, port: string, at?: { x: number; y: number }) =>
    put(extend(now, from, port, words, at));

  return (
    <S.Page>
      <EditorHead
        flow={flow}
        project={project}
        definition={now}
        problems={problems}
        draft={draft}
        canEdit={canEdit}
        canPublish={canPublish}
        onReview={() => setSelection(null)}
      />
      {!canEdit && (
        <S.Notice>
          <span>{t(onCopy ? 'flows.template.shared' : 'flows.readOnly', { project })}</span>
          {onCopy && (
            <Button size="sm" onClick={onCopy}>
              <Copy aria-hidden />
              {t('flows.template.copy', { project })}
            </Button>
          )}
        </S.Notice>
      )}
      {draft.conflict && (
        <S.Notice role="alert">
          <span>{t('flows.conflict.text')}</span>
          <Button size="sm" onClick={draft.takeTheirs}>
            {t('flows.conflict.theirs')}
          </Button>
          <Button size="sm" onClick={draft.keepMine}>
            {t('flows.conflict.mine')}
          </Button>
        </S.Notice>
      )}
      <S.Frame>
        <S.Board>
          {canEdit && (
            <S.Tools>
              <Palette onAdd={add} />
              <S.Group>
                <IconButton label={t('flows.undo')} disabled={!draft.canUndo} onClick={undo}>
                  <Undo2 />
                </IconButton>
                <IconButton label={t('flows.redo')} disabled={!draft.canRedo} onClick={redo}>
                  <Redo2 />
                </IconButton>
                <IconButton label={t('flows.arrange')} onClick={() => change(arrange)}>
                  <LayoutGrid />
                </IconButton>
              </S.Group>
            </S.Tools>
          )}
          <FlowBoard
            definition={now}
            agents={agents}
            skills={skills}
            problems={problems}
            selection={chosen}
            readOnly={!canEdit}
            cause={props.trigger}
            onSelect={setSelection}
            onChange={change}
            onConnect={(from, port, to) => change((d) => connect(d, from, port, to, words.option))}
            onExtend={grow}
            onDropBlock={(block, at) => {
              const like = stageOf(now, now.start);
              put(dropBlock(now, block, words, at, like));
            }}
            onRemove={remove}
          />
          {canEdit && <AskClaude flow={flow} project={project} />}
        </S.Board>
        <Inspector
          selection={chosen}
          definition={now}
          readOnly={!canEdit}
          onChange={change}
          onSelect={setSelection}
          onRemove={remove}
          onDuplicate={(key) => put(duplicate(now, key))}
          onExtend={grow}
        >
          {chosen ? (
            <StartPanel flow={flow} project={project} canSet={props.canStart} />
          ) : (
            <FlowPanel flow={flow} definition={now} problems={problems} onSelect={setSelection} />
          )}
        </Inspector>
      </S.Frame>
      <ConfirmDialog
        open={blocker.status === 'blocked'}
        title={t('flows.leave.title')}
        message={t('flows.leave.text')}
        confirmLabel={t('flows.leave.go')}
        onConfirm={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      />
    </S.Page>
  );
}
