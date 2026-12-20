import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Check, Send, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useMe } from '../../../../hooks/useMe';
import { useToast } from '../../../../hooks/useToast';
import { moveSkillVersion, skillKeys, type SkillDetail } from '../../../../services/api/skills';
import * as S from './style';

type Step = 'submit' | 'approve' | 'reject';

/** What the newest version can do next: go to approval, or be approved or rejected by a person. */
export function SkillActions({ skill }: { skill: SkillDetail }) {
  const { t } = useTranslation();
  const me = useMe();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const latest = skill.latest;
  const move = useMutation({
    mutationFn: (step: Step) => moveSkillVersion(skill.slug, latest!.number, step),
    onSuccess: (v, step) => {
      void queryClient.invalidateQueries({ queryKey: skillKeys.all });
      toast(t(`skills.actions.done.${step}`, { n: v.number }));
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });
  if (!latest) return null;

  if (latest.status === 'draft')
    return (
      <S.Actions>
        <Button variant="primary" onClick={() => move.mutate('submit')} disabled={move.isPending}>
          <Send aria-hidden />
          {t('skills.actions.submit', { n: latest.number })}
        </Button>
      </S.Actions>
    );
  if (latest.status !== 'in_review') return null;
  if (!me.is_instance_admin || me.kind !== 'human')
    return <S.Waiting>{t('skills.actions.waiting', { n: latest.number })}</S.Waiting>;
  return (
    <S.Actions>
      <Button onClick={() => move.mutate('reject')} disabled={move.isPending}>
        <X aria-hidden />
        {t('skills.actions.reject')}
      </Button>
      <Button variant="primary" onClick={() => move.mutate('approve')} disabled={move.isPending}>
        <Check aria-hidden />
        {t('skills.actions.approve', { n: latest.number })}
      </Button>
    </S.Actions>
  );
}
