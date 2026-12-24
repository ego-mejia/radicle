import { ArrowDown, ArrowUp, Plus, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton } from '../../../../ui/Button';
import { MAX_BLOCKS, NEW_BLOCKS, type BlockSpec } from '../../../spec';
import { Error, Hint, Panel, PanelTitle } from '../../style';
import { BlockOptions } from './components/BlockOptions';
import * as S from './style';

type Props = {
  spec: BlockSpec[];
  busy: boolean;
  /** Why the last change wasn't made. */
  error?: string;
  onChange?: (blocks: BlockSpec[]) => void;
};

const swap = (spec: BlockSpec[], a: number, b: number) =>
  spec.map((block, i) => (i === a ? spec[b]! : i === b ? spec[a]! : block));

/** The blocks of a view in order: change what each one asks for, move it, take it out or add
 * another one. */
export function Outline({ spec, busy, error, onChange }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const name = (block: BlockSpec) => block.title || t(`blocks.names.${block.type}`);
  const change = (blocks: BlockSpec[], next: number | null = null) => {
    setOpen(next);
    onChange?.(blocks);
  };
  const add = (block: BlockSpec) => {
    setAdding(false);
    const fresh =
      block.type === 'note' ? { ...block, text: t('blocks.builder.newNote') } : { ...block };
    change([...spec, fresh], spec.length);
  };
  const problem = error ? <Error role="alert">{error}</Error> : null;
  return (
    <Panel>
      <PanelTitle>{t('blocks.builder.blocks')}</PanelTitle>
      <S.List aria-label={t('blocks.builder.blocks')}>
        {spec.map((block, i) => (
          <li key={`${i}-${block.type}`}>
            <S.Row>
              <S.Name>
                <b>{name(block)}</b>
                <span>
                  {block.title ? t(`blocks.names.${block.type}`) : null}
                  {block.only ? t(`blocks.builder.only.${block.only}`) : null}
                </span>
              </S.Name>
              {onChange && (
                <S.Tools>
                  <IconButton
                    label={t('blocks.builder.options', { name: name(block) })}
                    aria-expanded={open === i}
                    active={open === i}
                    onClick={() => setOpen(open === i ? null : i)}
                  >
                    <SlidersHorizontal />
                  </IconButton>
                  <IconButton
                    label={t('blocks.builder.up', { name: name(block) })}
                    disabled={busy || i === 0}
                    onClick={() => change(swap(spec, i, i - 1))}
                  >
                    <ArrowUp />
                  </IconButton>
                  <IconButton
                    label={t('blocks.builder.down', { name: name(block) })}
                    disabled={busy || i === spec.length - 1}
                    onClick={() => change(swap(spec, i, i + 1))}
                  >
                    <ArrowDown />
                  </IconButton>
                  <IconButton
                    label={t('blocks.builder.remove', { name: name(block) })}
                    disabled={busy || spec.length === 1}
                    onClick={() => change(spec.filter((_, n) => n !== i))}
                  >
                    <X />
                  </IconButton>
                </S.Tools>
              )}
            </S.Row>
            {onChange && open === i && (
              <>
                <BlockOptions
                  spec={block}
                  onChange={(next) =>
                    change(
                      spec.map((b, n) => (n === i ? next : b)),
                      i,
                    )
                  }
                />
                {problem && <S.Problem>{problem}</S.Problem>}
              </>
            )}
          </li>
        ))}
      </S.List>
      {error && open === null ? problem : null}
      {onChange && spec.length < MAX_BLOCKS && (
        <div>
          <Button size="sm" aria-expanded={adding} onClick={() => setAdding(!adding)}>
            <Plus aria-hidden />
            {t('blocks.builder.add')}
          </Button>
          {adding && (
            <S.New role="group" aria-label={t('blocks.builder.add')}>
              {NEW_BLOCKS.map((block) => (
                <button key={block.type} type="button" disabled={busy} onClick={() => add(block)}>
                  <b>{t(`blocks.names.${block.type}`)}</b>
                  <span>{t(`blocks.builder.about.${block.type}`)}</span>
                </button>
              ))}
            </S.New>
          )}
        </div>
      )}
      <Hint>{t('blocks.builder.rule')}</Hint>
    </Panel>
  );
}
