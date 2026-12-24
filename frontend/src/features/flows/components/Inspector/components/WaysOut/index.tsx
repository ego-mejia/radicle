import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton } from '../../../../../../components/ui/Button';
import { Input, Select } from '../../../../../../components/ui/Input';
import {
  addPort,
  connect,
  removePort,
  renamePort,
  stageOf,
  type Definition,
  type Stage,
} from '../../../../lib/definition';
import type { InspectorProps } from '../..';
import * as S from '../../style';
import * as W from './style';

type Props = Pick<InspectorProps, 'definition' | 'readOnly' | 'onChange' | 'onSelect' | 'onExtend'>;

/** Points a way out somewhere else: its first connection moves, or a new one is made. */
function point(d: Definition, from: string, port: string, to: string, option: string) {
  const index = d.edges.findIndex((e) => e.from === from && e.port === port);
  const without = { ...d, edges: d.edges.filter((_, i) => i !== index) };
  return to ? connect(without, from, port, to, option) : without;
}

/** A way out's name. It changes the flow when it is left, and never into one already used. */
function PortName({ stage, port, onRename, ...rest }: PortNameProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(port);
  const keep = () => {
    const next = name.trim();
    const taken = stage.ports.out.some((p) => p !== port && p.toLowerCase() === next.toLowerCase());
    if (!next || taken) setName(port);
    else if (next !== port) onRename(next);
  };
  return (
    <Input
      aria-label={t('flows.ways.name')}
      maxLength={60}
      value={name}
      onChange={(e) => setName(e.target.value)}
      onBlur={keep}
      onKeyDown={(e) => e.key === 'Enter' && keep()}
      {...rest}
    />
  );
}
type PortNameProps = {
  stage: Stage;
  port: string;
  onRename: (name: string) => void;
  disabled: boolean;
};

/** Where a step goes next: its connections without the mouse. */
export function WaysOut({ stage, ...rest }: Props & { stage: Stage }) {
  const { definition, readOnly, onChange, onSelect, onExtend } = rest;
  const { t } = useTranslation();
  const option = t('flows.word.option');
  const several = stage.ports.out.length > 1;
  const others = definition.stages.filter((s) => s.key !== stage.key);
  return (
    <S.Group>
      <h3>{t('flows.ways.title')}</h3>
      {stage.ports.out.map((port) => {
        const ways = definition.edges.flatMap((e, index) =>
          e.from === stage.key && e.port === port ? [{ ...e, index }] : [],
        );
        return (
          <W.Way key={port}>
            {several && (
              <W.Named>
                <PortName
                  stage={stage}
                  port={port}
                  disabled={readOnly}
                  onRename={(name) => onChange((d) => renamePort(d, stage.key, port, name))}
                />
                {!readOnly && (
                  <IconButton
                    label={t('flows.ways.remove', { port })}
                    onClick={() => onChange((d) => removePort(d, stage.key, port))}
                  >
                    <X />
                  </IconButton>
                )}
              </W.Named>
            )}
            <Select
              aria-label={several ? t('flows.ways.toFrom', { port }) : t('flows.ways.to')}
              value={ways[0]?.to ?? ''}
              disabled={readOnly}
              onChange={(e) =>
                e.target.value === '+'
                  ? onExtend(stage.key, port)
                  : onChange((d) => point(d, stage.key, port, e.target.value, option))
              }
            >
              <option value="">{t(several ? 'flows.ways.nowhere' : 'flows.ways.ends')}</option>
              {others.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.name}
                </option>
              ))}
              {!ways.length && <option value="+">{t('flows.ways.new')}</option>}
            </Select>
            {ways.slice(1).map((way) => (
              <Button
                key={way.index}
                size="sm"
                variant="ghost"
                onClick={() => onSelect({ edge: way.index })}
              >
                {way.when ?? t('flows.edge.default')}: {stageOf(definition, way.to)?.name}
              </Button>
            ))}
          </W.Way>
        );
      })}
      {!readOnly && stage.ports.out.length < 8 && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onChange((d) => addPort(d, stage.key, option))}
        >
          <Plus aria-hidden />
          {t('flows.ways.add')}
        </Button>
      )}
    </S.Group>
  );
}
