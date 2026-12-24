import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Copy, MoreHorizontal, Pencil, Table2, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../components/ui/Button';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { Menu } from '../../../../components/ui/Menu';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import {
  deletePlanView,
  fetchPlanPeople,
  planViewKeys,
} from '../../../../services/api/planningViews';
import type { ProjectsTableState } from '../../hooks/useProjectsTable';
import { ProjectsTable } from '../ProjectsTable';
import { TableOptions } from '../TableOptions';
import type { Tones } from '../../lib/projects';
import * as S from './style';

type Props = {
  table: ProjectsTableState;
  tones: Tones;
  /** Opens a saved view, or the table that isn't saved. */
  onOpen: (id: string | undefined) => void;
  onRename: () => void;
  onCopy: () => void;
};

/** The projects table (RAD-188): the open view's line, the saved views, and the rows. */
export function TableTab({ table, tones, onOpen, onRename, onCopy }: Props) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const client = useQueryClient();
  const [deleting, setDeleting] = useState(false);
  const { view, views, rows, columns, states, canEdit, change } = table;
  const people = useQuery({
    queryKey: planViewKeys.people,
    queryFn: fetchPlanPeople,
    enabled: Boolean(view?.can_edit),
  });
  const remove = useMutation({
    mutationFn: (id: string) => deletePlanView(id),
    onSuccess: () => {
      setDeleting(false);
      toast(t('planning.table.deleted'));
      onOpen(undefined);
      return client.invalidateQueries({ queryKey: planViewKeys.list });
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  if (table.error)
    return (
      <LoadFailed
        error={table.error}
        notFound={t('planning.table.viewNotFound')}
        onRetry={table.refetch}
      />
    );
  if (!rows) return <PageSpinner />;
  const shared = view?.shared_with.map((s) => s.label).join(', ');

  return (
    <S.Tab>
      <S.Bar>
        <S.Line>
          {view ? (
            <>
              <Badge tone="accent">{t('planning.table.saved')}</Badge>
              <b>{view.name}</b>
              <S.Muted>
                {[
                  view.mine
                    ? t('planning.table.byYou')
                    : t('planning.table.by', { name: view.owner.display_name }),
                  shared && t('planning.table.sharedWith', { names: shared }),
                  !canEdit && t('planning.table.onlyLook'),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </S.Muted>
            </>
          ) : (
            <S.Muted>{t('planning.table.unsaved')}</S.Muted>
          )}
        </S.Line>
        {(views.length > 0 || view) && (
          <Menu
            align="end"
            trigger={
              <Button size="sm">
                <Table2 aria-hidden />
                {t('planning.table.views')}
                <ChevronDown aria-hidden />
              </Button>
            }
            items={[
              ...views.map((v) => ({
                key: v.id,
                label: v.name,
                hint: v.mine ? undefined : v.owner.display_name,
                onSelect: () => onOpen(v.id),
              })),
              { separator: true as const, key: 'line' },
              {
                key: 'all',
                label: t('planning.table.withoutView'),
                onSelect: () => onOpen(undefined),
              },
            ]}
          />
        )}
        {canEdit && <TableOptions columns={columns} states={states} onChange={change} />}
        {view && (
          <Menu
            align="end"
            trigger={
              <IconButton label={t('planning.table.more')}>
                <MoreHorizontal />
              </IconButton>
            }
            items={[
              ...(canEdit
                ? [
                    {
                      key: 'rename',
                      label: t('planning.table.rename'),
                      icon: <Pencil />,
                      onSelect: onRename,
                    },
                  ]
                : []),
              {
                key: 'copy',
                label: t('planning.table.copy'),
                icon: <Copy />,
                onSelect: onCopy,
              },
              ...(view.mine
                ? [
                    {
                      key: 'delete',
                      label: t('planning.table.delete'),
                      icon: <Trash2 />,
                      danger: true,
                      onSelect: () => setDeleting(true),
                    },
                  ]
                : []),
            ]}
          />
        )}
      </S.Bar>
      {rows.length ? (
        <ProjectsTable
          rows={rows}
          columns={columns}
          tones={tones}
          people={people.data?.people ?? []}
          onChange={view && canEdit ? (key, row) => change({ rows: { [key]: row } }) : undefined}
        />
      ) : (
        <EmptyState
          plant="seed"
          title={t('planning.table.empty')}
          text={t(states.length ? 'planning.table.emptyStates' : 'planning.table.emptyProjects')}
        />
      )}
      <S.Muted as="p">{t('planning.table.help')}</S.Muted>
      {view && (
        <ConfirmDialog
          open={deleting}
          title={t('planning.table.deleteTitle', { name: view.name })}
          message={t('planning.table.deleteText')}
          confirmLabel={t('planning.table.delete')}
          onConfirm={() => remove.mutate(view.id)}
          onCancel={() => setDeleting(false)}
        />
      )}
    </S.Tab>
  );
}
