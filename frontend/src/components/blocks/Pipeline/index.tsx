import { useTranslation } from 'react-i18next';
import type { PipelineBlock } from '../types';
import * as S from './style';

/** What goes in, the steps it goes through and what comes out. */
export function Pipeline({ input, steps, output }: Omit<PipelineBlock, 'type' | 'title'>) {
  const { t } = useTranslation();
  return (
    <S.Flow aria-label={t('blocks.pipeline.label')}>
      <S.End>
        <S.Small>{t('blocks.pipeline.input')}</S.Small>
        {input}
      </S.End>
      {steps.map((step, i) => (
        <S.Step key={i}>
          <S.Dot aria-hidden>{i + 1}</S.Dot>
          <span>{step.label}</span>
          {step.detail ? <S.Small>{step.detail}</S.Small> : null}
        </S.Step>
      ))}
      <S.End $out>
        <S.Small>{t('blocks.pipeline.output')}</S.Small>
        {output}
      </S.End>
    </S.Flow>
  );
}
