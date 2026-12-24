import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton } from '../../../../components/ui/Button';
import { Field, FormError } from '../../../../components/ui/Field';
import { Input, Select } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import { createPlan } from '../../../../services/api/milestoneWaves';
import type { fetchProject } from '../../../../services/api/projects';
import { newRow, parsePlan, wavesOf, type Row } from '../../lib/plan';
import * as S from './style';

type Props = {
  project: Awaited<ReturnType<typeof fetchProject>>;
  milestone: string;
  /** The last wave there is; 0 without any. */
  last: number;
  onClose: () => void;
};

/** Several tickets at once from a plan: write them or paste the list, and mark which ones go
 * at the same time. The waves come out of that. */
export function PlanTickets({ project, milestone, last, onClose }: Props) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const areas = project.areas.filter((a) => !a.archived);
  const only = areas.length === 1 ? areas[0]!.name : '';
  const [rows, setRows] = useState<Row[]>(() => [newRow({ area: only })]);
  const [first, setFirst] = useState(last + 1);
  const waves = wavesOf(rows, first);
  const written = rows.filter((r) => r.title.trim());
  const ready = written.length > 0 && written.every((r) => r.area);

  const change = (id: string, patch: Partial<Row>) =>
    setRows((now) => now.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  /** The first area someone picks is for the ones without any. */
  const pickArea = (id: string, area: string) =>
    setRows((now) => now.map((r) => (r.id === id || !r.area ? { ...r, area } : r)));
  /** A list pasted in a title becomes a row per line. */
  const paste = (row: Row, e: React.ClipboardEvent) => {
    const found = parsePlan(e.clipboardData.getData('text'));
    if (found.length < 2) return;
    e.preventDefault();
    setRows((now) => {
      const at = now.findIndex((r) => r.id === row.id);
      const added = found.map((it, i) =>
        newRow({ ...it, area: row.area || only, parallel: i ? it.parallel : row.parallel }),
      );
      return [...now.slice(0, at), ...added, ...now.slice(row.title.trim() ? at : at + 1)];
    });
  };
  const create = useMutation({
    mutationFn: () =>
      createPlan(project.key, milestone, {
        tickets: written.map((r) => ({
          title: r.title,
          description_md: r.description,
          area: r.area,
          parallel: r.parallel,
          type: 'task' as const,
          tags: [],
        })),
        first_wave: first > 1 ? first : null,
      }),
    onSuccess: ({ tickets }) => {
      toast(
        t('planning.canvas.plan.done', {
          count: tickets.length,
          keys: tickets.map((x) => x.key).join(', '),
        }),
      );
      onClose();
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['tickets'] }),
  });
  const form = 'plan-tickets';
  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('planning.canvas.plan.title')}
      width={720}
      footer={
        <>
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form={form} variant="primary" disabled={!ready || create.isPending}>
            {t('planning.canvas.plan.create', { count: written.length })}
          </Button>
        </>
      }
    >
      <S.Form
        id={form}
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) create.mutate();
        }}
      >
        <p>{t('planning.canvas.plan.help')}</p>
        <S.Table>
          <thead>
            <tr>
              <th>{t('planning.canvas.plan.ticket')}</th>
              <th>{t('ticket.fields.area')}</th>
              <th>{t('planning.canvas.plan.parallel')}</th>
              <th>{t('ticket.fields.wave')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.id}>
                <td>
                  <Input
                    autoFocus={i === 0}
                    maxLength={200}
                    aria-label={t('planning.canvas.plan.name', { number: i + 1 })}
                    placeholder={t('planning.canvas.plan.placeholder')}
                    value={row.title}
                    onChange={(e) => change(row.id, { title: e.target.value })}
                    onPaste={(e) => paste(row, e)}
                  />
                  {row.description && (
                    <small>
                      {t('planning.canvas.plan.checklist', {
                        count: row.description.split('\n').length,
                      })}
                    </small>
                  )}
                </td>
                <td>
                  <Select
                    aria-label={t('planning.canvas.plan.areaOf', { number: i + 1 })}
                    value={row.area}
                    onChange={(e) => pickArea(row.id, e.target.value)}
                  >
                    <option value="">{t('flows.start.pick')}</option>
                    {areas.map((a) => (
                      <option key={a.name}>{a.name}</option>
                    ))}
                  </Select>
                </td>
                <td>
                  {i > 0 && (
                    <label>
                      <input
                        type="checkbox"
                        checked={row.parallel}
                        onChange={(e) => change(row.id, { parallel: e.target.checked })}
                      />
                      {t('planning.canvas.plan.together')}
                    </label>
                  )}
                </td>
                <td>
                  <S.Wave>{t('planning.canvas.wave', { wave: waves[i] })}</S.Wave>
                </td>
                <td>
                  {rows.length > 1 && (
                    <IconButton
                      label={t('planning.canvas.plan.remove', { number: i + 1 })}
                      onClick={() => setRows((now) => now.filter((r) => r.id !== row.id))}
                    >
                      <X />
                    </IconButton>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </S.Table>
        <S.Foot>
          <Button
            size="sm"
            onClick={() => {
              const area = rows[rows.length - 1]?.area ?? only;
              setRows((now) => [...now, newRow({ area })]);
            }}
          >
            <Plus aria-hidden />
            {t('planning.canvas.plan.add')}
          </Button>
          {last > 0 && (
            <Field label={t('planning.canvas.plan.first')}>
              <Select value={first} onChange={(e) => setFirst(Number(e.target.value))}>
                {Array.from({ length: last + 1 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {t(n > last ? 'planning.canvas.newWave' : 'planning.canvas.wave', { wave: n })}
                  </option>
                ))}
              </Select>
            </Field>
          )}
        </S.Foot>
      </S.Form>
      <FormError>{create.error && errorMessage(create.error)}</FormError>
    </Modal>
  );
}
