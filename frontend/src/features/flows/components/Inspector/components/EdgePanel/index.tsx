import { Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../../../components/ui/Button';
import { Field } from '../../../../../../components/ui/Field';
import { Input } from '../../../../../../components/ui/Input';
import { patchEdge, stageOf, waysOut, type Edge } from '../../../../lib/definition';
import type { InspectorProps } from '../..';
import * as S from '../../style';

type Props = InspectorProps & { edge: Edge; index: number };

/** A connection: when it is taken and, if it goes back, how many times. */
export function EdgePanel({ edge, index, definition, readOnly, onChange, onRemove }: Props) {
  const { t } = useTranslation();
  const from = stageOf(definition, edge.from);
  const to = stageOf(definition, edge.to);
  const several = waysOut(definition, edge.from).length > 1;
  return (
    <>
      <S.Title>{t('flows.edge.label', { from: from?.name, to: to?.name })}</S.Title>
      <Field
        label={t('flows.edge.when')}
        hint={t(several ? 'flows.edge.whenHint' : 'flows.edge.whenAlways')}
      >
        <Input
          value={edge.when ?? ''}
          maxLength={60}
          disabled={readOnly}
          onChange={(e) =>
            onChange((d) => patchEdge(d, index, { when: e.target.value || null }), `when-${index}`)
          }
        />
      </Field>
      {edge.max_loops !== null && (
        <Field label={t('flows.edge.max')} hint={t('flows.edge.maxHint')}>
          <Input
            type="number"
            min={1}
            max={20}
            value={edge.max_loops}
            disabled={readOnly}
            onChange={(e) => {
              const n = Math.min(20, Math.max(1, Math.round(Number(e.target.value)) || 1));
              onChange((d) => patchEdge(d, index, { max_loops: n }), `loops-${index}`);
            }}
          />
        </Field>
      )}
      {!readOnly && (
        <S.Actions>
          <Button size="sm" variant="danger" onClick={() => onRemove({ edge: index })}>
            <Trash2 aria-hidden />
            {t('flows.edge.remove')}
          </Button>
        </S.Actions>
      )}
    </>
  );
}
