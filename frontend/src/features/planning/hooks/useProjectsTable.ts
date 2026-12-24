import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useErrorMessage } from '../../../hooks/useErrorMessage';
import { useToast } from '../../../hooks/useToast';
import {
  changePlanView,
  fetchPlanTable,
  fetchPlanView,
  fetchPlanViews,
  planViewKeys,
  type PlanViewChange,
} from '../../../services/api/planningViews';
import { COLUMNS, type Column, type State } from '../lib/table';

/** The projects table (RAD-188): the saved view in the URL, or a table of the chosen projects
 * that isn't saved. A saved view saves each change; the columns and states of the other one
 * live here until someone saves it with a name. */
export function useProjectsTable(selected: string[], viewId: string | undefined, on: boolean) {
  const client = useQueryClient();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const [columns, setColumns] = useState<Column[]>(COLUMNS);
  const [states, setStates] = useState<State[]>([]);
  const views = useQuery({
    queryKey: planViewKeys.list,
    queryFn: fetchPlanViews,
    enabled: on,
  });
  const saved = useQuery({
    queryKey: planViewKeys.view(viewId ?? ''),
    queryFn: () => fetchPlanView(viewId!),
    enabled: on && Boolean(viewId),
    retry: false,
  });
  const loose = useQuery({
    queryKey: planViewKeys.table(selected),
    queryFn: () => fetchPlanTable(selected),
    enabled: on && !viewId,
  });
  const save = useMutation({
    mutationFn: (body: PlanViewChange) => changePlanView(viewId!, body),
    onSuccess: (view) => {
      client.setQueryData(planViewKeys.view(view.id), view);
      if (view.name !== saved.data?.name)
        void client.invalidateQueries({ queryKey: planViewKeys.list });
    },
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  const view = viewId ? saved.data : undefined;
  const query = viewId ? saved : loose;
  const change = (body: PlanViewChange) => {
    if (view) return save.mutate(body);
    if (body.columns) setColumns(body.columns);
    if (body.states) setStates(body.states);
  };
  return {
    views: views.data ?? [],
    view,
    rows: view ? view.rows : loose.data?.filter((r) => !states.length || states.includes(r.state)),
    columns: view?.columns ?? columns,
    states: view?.states ?? states,
    canEdit: view ? view.can_edit : true,
    saving: save.isPending,
    change,
    error: query.error,
    refetch: () => void query.refetch(),
  };
}

export type ProjectsTableState = ReturnType<typeof useProjectsTable>;
