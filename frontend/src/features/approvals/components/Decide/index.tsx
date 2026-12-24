import { Check, X } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import * as S from './style';

type Props = {
  canDecide: boolean;
  pending: boolean;
  onApprove: () => void;
  onReject: () => void;
  /** What each button says, when approving is more than "Approve". */
  approve?: string;
  reject?: string;
};

const typing = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  !(el instanceof HTMLInputElement && el.type === 'checkbox') &&
  (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/** Approve or reject, also with A and C (ui.md, Por aprobar). Only a person decides. */
export function Decide({ canDecide, pending, onApprove, onReject, approve, reject }: Props) {
  const { t } = useTranslation();
  useEffect(() => {
    if (!canDecide) return;
    const onKey = (e: KeyboardEvent) => {
      if (pending || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      if (e.key === 'a') onApprove();
      if (e.key === 'c') onReject();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canDecide, pending, onApprove, onReject]);

  if (!canDecide) return <S.Waiting>{t('approvals.waiting')}</S.Waiting>;
  return (
    <S.Buttons>
      <Button onClick={onReject} disabled={pending}>
        <X aria-hidden />
        {reject ?? t('approvals.reject')}
        <kbd>C</kbd>
      </Button>
      <Button variant="primary" onClick={onApprove} disabled={pending}>
        <Check aria-hidden />
        {approve ?? t('approvals.approve')}
        <kbd>A</kbd>
      </Button>
    </S.Buttons>
  );
}
