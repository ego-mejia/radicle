import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BlockSpec, ViewRange } from '../../../components/blocks/spec';
import {
  composeView,
  customViewKeys,
  fetchCustomView,
  type ViewDraft,
} from '../../../services/api/customViews';

/** A view on screen: the saved one (`id`) or a new one (`start`), in the range the reader
 * picked and with the changes not saved yet. A change stays only if Radicle can work it out;
 * otherwise the view stays as it was, with the reason. */
export function useDrawnView(id: string | null, start?: ViewDraft) {
  const { i18n } = useTranslation();
  const client = useQueryClient();
  const [range, setRange] = useState<ViewRange | undefined>();
  const [blocks, setBlocks] = useState<BlockSpec[] | null>(null);
  const lang = i18n.language;
  const saved = useQuery({
    queryKey: customViewKeys.drawn(id ?? 'new', lang),
    queryFn: () => fetchCustomView(id!, undefined, lang),
    enabled: id !== null,
    staleTime: 15_000,
    retry: false,
  });
  const base: ViewDraft | undefined = saved.data
    ? { ...pick(saved.data), blocks: saved.data.spec }
    : start;
  const draft = (next: BlockSpec[] | null = blocks): ViewDraft | undefined =>
    base && { ...base, range: range ?? base.range, blocks: next ?? base.blocks };
  const key = (next: BlockSpec[] | null) => [
    ...customViewKeys.drawn(id ?? 'new', lang),
    draft(next),
  ];
  const own = id === null || range !== undefined || blocks !== null;
  const drawn = useQuery({
    queryKey: key(blocks),
    queryFn: () => composeView(draft()!, lang),
    enabled: own && base !== undefined,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
    retry: false,
  });
  const change = useMutation({
    mutationFn: (next: BlockSpec[]) => composeView(draft(next)!, lang),
    onSuccess: (view, next) => {
      client.setQueryData(key(next), view);
      setBlocks(next);
    },
  });
  return {
    view: (own ? drawn.data : undefined) ?? saved.data,
    summary: saved.data?.view,
    error: change.error ?? drawn.error,
    failed: id === null ? null : saved.error,
    retry: () => void saved.refetch(),
    busy: change.isPending || (own && drawn.isPlaceholderData),
    changed: blocks !== null,
    draft,
    setRange: (next: ViewRange) => {
      change.reset();
      setRange(next);
    },
    change: change.mutate,
    drop: () => {
      change.reset();
      setBlocks(null);
    },
  };
}

const pick = ({ title, description, range, query }: ViewDraft | Omit<ViewDraft, 'blocks'>) => ({
  title,
  description,
  range,
  query,
});
