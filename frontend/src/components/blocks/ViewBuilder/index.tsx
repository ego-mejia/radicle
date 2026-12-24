import { Braces, LayoutList } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../ui/Button';
import { BlockView } from '../BlockView';
import { pairBlocks, type BlockSpec, type ComposedView, type ViewRange } from '../spec';
import { Outline } from './components/Outline';
import { SpecCode } from './components/SpecCode';
import * as S from './style';

type Props = {
  view: ComposedView;
  busy?: boolean;
  error?: string | null;
  onRange: (range: ViewRange) => void;
  /** The blocks after a change; without it, the view only shows what it is made of. */
  onBlocks?: (blocks: BlockSpec[]) => void;
  /** What the page or the chat adds next to the title. */
  actions?: ReactNode;
  /** Under the blocks, like the question before saving. */
  children?: ReactNode;
  heading?: boolean;
};

/** A view made of kit blocks with week and month, what it is made of and how to change it
 * (RAD-178): the same in the app and in the chat. */
export function ViewBuilder({
  view,
  busy = false,
  error,
  onRange,
  onBlocks,
  actions,
  children,
  heading = true,
}: Props) {
  const { t } = useTranslation();
  const [panel, setPanel] = useState<'blocks' | 'spec' | null>(null);
  const toggle = (next: 'blocks' | 'spec') => setPanel(panel === next ? null : next);
  const blocks = pairBlocks(view);
  // The server says in which block it is; here that block is the one being changed.
  const problem = error?.replace(/^blocks[\w.]*: /, '');
  const changing = panel === 'blocks' && Boolean(onBlocks);
  return (
    <S.View aria-busy={busy}>
      <S.Head>
        <div>
          {heading && <S.Title>{view.title}</S.Title>}
          <S.Subtitle>{view.subtitle}</S.Subtitle>
        </div>
        <S.Ranges role="group" aria-label={t('blocks.builder.range')}>
          {(['week', 'month'] as const).map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={view.range === r}
              onClick={() => onRange(r)}
            >
              {t(`blocks.builder.ranges.${r}`)}
            </button>
          ))}
        </S.Ranges>
      </S.Head>
      {problem && !changing ? <S.Error role="alert">{problem}</S.Error> : null}
      <S.Blocks $busy={busy}>
        {blocks.map(({ block, index }) => block && <BlockView key={index} block={block} />)}
      </S.Blocks>
      {children}
      <S.Bar>
        <Button size="sm" aria-expanded={panel === 'blocks'} onClick={() => toggle('blocks')}>
          <LayoutList aria-hidden />
          {t(onBlocks ? 'blocks.builder.change' : 'blocks.builder.show')}
        </Button>
        <Button size="sm" aria-expanded={panel === 'spec'} onClick={() => toggle('spec')}>
          <Braces aria-hidden />
          {t('blocks.builder.how')}
        </Button>
        {actions}
      </S.Bar>
      {panel === 'blocks' && (
        <Outline spec={view.spec} busy={busy} error={problem} onChange={onBlocks} />
      )}
      {panel === 'spec' && <SpecCode view={view} />}
    </S.View>
  );
}
