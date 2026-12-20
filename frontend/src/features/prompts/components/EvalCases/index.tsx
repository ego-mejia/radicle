import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton } from '../../../../components/ui/Button';
import { FormError } from '../../../../components/ui/Field';
import { Input, Textarea } from '../../../../components/ui/Input';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useMe } from '../../../../hooks/useMe';
import {
  addEvalCase,
  agentKeys,
  deleteEvalCase,
  fetchEvalCases,
  type EvalCase,
} from '../../../../services/api/agents';
import { ViaMcp } from '../../../agents/components/ViaMcp';
import * as S from './style';

type Props = { handle: string; versions: number[] };

const resultOf = (c: EvalCase, v: number) => c.results.find((r) => r.version === v);

/** The agent's eval set, one column per version: the in-use one against the proposal. */
export function EvalCases({ handle, versions }: Props) {
  const { t } = useTranslation();
  const me = useMe();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<{ name: string; input: string; expected: string } | null>(
    null,
  );
  const { data: cases } = useQuery({
    queryKey: agentKeys.evals(handle),
    queryFn: () => fetchEvalCases(handle),
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: agentKeys.evals(handle) });
  const add = useMutation({
    mutationFn: () => addEvalCase(handle, draft!),
    onSuccess: () => {
      refresh();
      setDraft(null);
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteEvalCase(handle, id),
    onSuccess: refresh,
  });
  const list = cases ?? [];
  const score = (v: number) => {
    const ran = list.map((c) => resultOf(c, v)).filter((r) => r !== undefined);
    return { passed: ran.filter((r) => r.passed).length, ran: ran.length };
  };

  return (
    <S.Box>
      <S.Scores>
        {versions.map((v) => {
          const { passed, ran } = score(v);
          return (
            <li key={v}>
              <b>v{v}</b>
              {ran
                ? t('prompts.evals.score', { passed, total: list.length })
                : t('prompts.evals.notRun')}
            </li>
          );
        })}
      </S.Scores>
      {list.length === 0 ? (
        <S.Muted>{t('prompts.evals.empty')}</S.Muted>
      ) : (
        <S.Table>
          <thead>
            <tr>
              <th>{t('prompts.evals.case')}</th>
              {versions.map((v) => (
                <th key={v}>v{v}</th>
              ))}
              {me.is_instance_admin && <th aria-label={t('prompts.evals.actions')} />}
            </tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.id}>
                <td>
                  <b>{c.name}</b>
                  <small>{c.input}</small>
                  {c.expected && <small>{t('prompts.evals.expects', { what: c.expected })}</small>}
                </td>
                {versions.map((v) => {
                  const r = resultOf(c, v);
                  return (
                    <S.Result key={v} $passed={r?.passed} title={r?.output || undefined}>
                      {!r ? (
                        '—'
                      ) : r.passed ? (
                        <Check aria-label={t('prompts.evals.pass')} />
                      ) : (
                        <X aria-label={t('prompts.evals.fail')} />
                      )}
                    </S.Result>
                  );
                })}
                {me.is_instance_admin && (
                  <td>
                    <IconButton
                      label={t('prompts.evals.remove', { name: c.name })}
                      onClick={() => remove.mutate(c.id)}
                    >
                      <Trash2 />
                    </IconButton>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </S.Table>
      )}
      {me.is_instance_admin &&
        (draft ? (
          <S.Form
            aria-label={t('prompts.evals.new')}
            onSubmit={(e) => {
              e.preventDefault();
              add.mutate();
            }}
          >
            <Input
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder={t('prompts.evals.name')}
              aria-label={t('prompts.evals.name')}
              maxLength={120}
            />
            <Textarea
              value={draft.input}
              onChange={(e) => setDraft({ ...draft, input: e.target.value })}
              placeholder={t('prompts.evals.input')}
              aria-label={t('prompts.evals.input')}
              rows={3}
            />
            <Input
              value={draft.expected}
              onChange={(e) => setDraft({ ...draft, expected: e.target.value })}
              placeholder={t('prompts.evals.expected')}
              aria-label={t('prompts.evals.expected')}
            />
            <S.Buttons>
              <Button onClick={() => setDraft(null)}>{t('common.cancel')}</Button>
              <Button type="submit" variant="primary" disabled={add.isPending}>
                {t('prompts.evals.add')}
              </Button>
            </S.Buttons>
            {add.error && <FormError>{errorMessage(add.error)}</FormError>}
          </S.Form>
        ) : (
          <Button size="sm" onClick={() => setDraft({ name: '', input: '', expected: '' })}>
            <Plus aria-hidden />
            {t('prompts.evals.new')}
          </Button>
        ))}
      <ViaMcp tools={['add_eval_case', `run_prompt_eval ${handle} ${versions.at(-1) ?? 1}`]} />
    </S.Box>
  );
}
