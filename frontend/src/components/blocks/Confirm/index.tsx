import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../ui/Button';
import type { ConfirmBlock } from '../types';
import * as S from './style';

type Props = Pick<ConfirmBlock, 'ask' | 'yes' | 'no'> & {
  /** Called once with the answer; in the chat, yes calls the block's tool. */
  onAnswer?: (yes: boolean) => void;
};

/** A question before an action the agent proposes; nothing happens until the reader says yes. */
export function Confirm({ ask, yes, no, onAnswer }: Props) {
  const { t } = useTranslation();
  const [answer, setAnswer] = useState<boolean | null>(null);
  const reply = (value: boolean) => {
    setAnswer(value);
    onAnswer?.(value);
  };
  return (
    <S.Box role="group" aria-label={ask}>
      <S.Ask>{ask}</S.Ask>
      {answer === null ? (
        <S.Buttons>
          <Button variant="primary" size="sm" onClick={() => reply(true)}>
            {yes ?? t('blocks.confirm.yes')}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => reply(false)}>
            {no ?? t('blocks.confirm.no')}
          </Button>
        </S.Buttons>
      ) : (
        <S.Answer role="status">
          {answer ? t('blocks.confirm.sent') : t('blocks.confirm.dropped')}
        </S.Answer>
      )}
    </S.Box>
  );
}
