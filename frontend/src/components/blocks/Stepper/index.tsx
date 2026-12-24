import { useTranslation } from 'react-i18next';
import type { StepperBlock } from '../types';
import * as S from './style';

/** Where a process is: each step done, current, next or blocked. */
export function Stepper({ steps }: Pick<StepperBlock, 'steps'>) {
  const { t } = useTranslation();
  return (
    <S.Steps aria-label={t('blocks.stepper.label')}>
      {steps.map((step, i) => (
        <S.Step
          key={i}
          $status={step.status}
          aria-current={step.status === 'current' ? 'step' : undefined}
        >
          <S.Dot aria-hidden>{step.status === 'done' ? '✓' : i + 1}</S.Dot>
          <S.Label>{step.label}</S.Label>
          <S.Status>{t(`blocks.stepper.${step.status}`)}</S.Status>
          {step.detail ? <S.Detail>{step.detail}</S.Detail> : null}
        </S.Step>
      ))}
    </S.Steps>
  );
}
