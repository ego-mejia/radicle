import { Copy, Flag, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../../../components/ui/Button';
import { Field } from '../../../../../../components/ui/Field';
import { Input, Textarea } from '../../../../../../components/ui/Input';
import { GATES, patchStage, type Stage } from '../../../../lib/definition';
import type { InspectorProps } from '../..';
import * as S from '../../style';
import { WaysOut } from '../WaysOut';

/** An empty field is no limit; anything else, a whole number the server takes. */
const whole = (text: string, max: number) => {
  const n = Math.round(Number(text));
  return text.trim() && n >= 1 ? Math.min(n, max) : null;
};

/** What a step has besides what its node already shows. */
export function StagePanel({ stage, ...rest }: InspectorProps & { stage: Stage }) {
  const { definition, readOnly, onChange, onRemove, onDuplicate } = rest;
  const { t } = useTranslation();
  const set = (patch: Partial<Stage>, field?: string) =>
    onChange((d) => patchStage(d, stage.key, patch), field && `${field}-${stage.key}`);
  return (
    <>
      <Field label={t('flows.stage.name')}>
        <Input
          value={stage.name}
          maxLength={60}
          disabled={readOnly}
          onChange={(e) => set({ name: e.target.value }, 'name')}
        />
      </Field>
      {!stage.agent && (
        <Field label={t('flows.stage.role')} hint={t('flows.stage.roleHint')}>
          <Input
            value={stage.role ?? ''}
            maxLength={60}
            disabled={readOnly}
            onChange={(e) => set({ role: e.target.value || null }, 'role')}
          />
        </Field>
      )}
      <S.Group role="radiogroup" aria-label={t('flows.stage.gate')}>
        <h3>{t('flows.stage.gate')}</h3>
        {GATES.map((gate) => (
          <S.Choice key={gate}>
            <input
              type="radio"
              name={`gate-${stage.key}`}
              checked={stage.gate === gate}
              disabled={readOnly}
              onChange={() => set({ gate })}
            />
            {t(`flows.gate.${gate}`)}
            <small>{t(`flows.gate.${gate}Help`)}</small>
          </S.Choice>
        ))}
      </S.Group>
      <Field label={t('flows.stage.deliverable')}>
        <Textarea
          rows={2}
          value={stage.deliverable}
          maxLength={500}
          placeholder={t('flows.stage.deliverableHint')}
          disabled={readOnly}
          onChange={(e) => set({ deliverable: e.target.value }, 'deliverable')}
        />
      </Field>
      <WaysOut stage={stage} {...rest} />
      <S.Group>
        <h3>{t('flows.stage.limits')}</h3>
        <S.Pair>
          <Field label={t('flows.stage.minutes')}>
            <Input
              type="number"
              min={1}
              value={stage.max_minutes ?? ''}
              disabled={readOnly}
              onChange={(e) => set({ max_minutes: whole(e.target.value, 100_000) }, 'minutes')}
            />
          </Field>
          <Field label={t('flows.stage.tokens')}>
            <Input
              type="number"
              min={1}
              value={stage.budget.tokens ?? ''}
              disabled={readOnly}
              onChange={(e) =>
                set(
                  { budget: { ...stage.budget, tokens: whole(e.target.value, 100_000_000) } },
                  'tokens',
                )
              }
            />
          </Field>
        </S.Pair>
        <S.Muted>{t('flows.stage.limitsHint')}</S.Muted>
      </S.Group>
      {!readOnly && (
        <S.Actions>
          {definition.start !== stage.key && (
            <Button size="sm" onClick={() => onChange((d) => ({ ...d, start: stage.key }))}>
              <Flag aria-hidden />
              {t('flows.stage.start')}
            </Button>
          )}
          <Button size="sm" onClick={() => onDuplicate(stage.key)}>
            <Copy aria-hidden />
            {t('flows.stage.duplicate')}
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={definition.stages.length < 2}
            onClick={() => onRemove({ stage: stage.key })}
          >
            <Trash2 aria-hidden />
            {t('common.delete')}
          </Button>
        </S.Actions>
      )}
    </>
  );
}
