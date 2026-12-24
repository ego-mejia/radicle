import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Field } from '../../../../components/ui/Field';
import { Input } from '../../../../components/ui/Input';
import { useDebounced } from '../../../../hooks/useDebounced';
import { fetchNode, folioKeys, searchDocs } from '../../../../services/api/folio';
import * as S from './style';

type Props = {
  label: string;
  hint?: string;
  error?: string | null;
  onPick: (node: string) => void;
};

const LINK = /\/p\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/;

/** Find a published page by its words, or any page you can open by its link. */
export function PageSearch({ label, hint, error, onPick }: Props) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const q = useDebounced(text.trim(), 200);
  const linked = LINK.exec(q)?.[1] ?? '';
  const search = useQuery({
    queryKey: folioKeys.search(q, 'hybrid', {}),
    queryFn: () => searchDocs(q, 'hybrid', {}, 8, false),
    enabled: q.length > 0 && !linked,
  });
  const page = useQuery({
    queryKey: folioKeys.node(linked),
    queryFn: () => fetchNode(linked),
    enabled: Boolean(linked),
    retry: false,
  });
  const seen = new Set<string>();
  const found = linked
    ? page.data && [{ node_id: page.data.id, title: page.data.title, space: page.data.space }]
    : q && search.data?.items;
  const hits = (found || []).filter((h) => !seen.has(h.node_id) && Boolean(seen.add(h.node_id)));
  const nothing = Boolean(q) && !hits.length && (search.isSuccess || page.isError);

  return (
    <>
      <Field label={label} hint={hint} error={error}>
        <Input type="search" value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      {nothing && <S.None role="status">{t('folio.pageSearch.none')}</S.None>}
      {hits.length > 0 && (
        <S.Hits>
          {hits.map((hit) => (
            <li key={hit.node_id}>
              <S.Hit
                type="button"
                onClick={() => {
                  onPick(hit.node_id);
                  setText('');
                }}
              >
                {hit.title}
                <small>{hit.space}</small>
              </S.Hit>
            </li>
          ))}
        </S.Hits>
      )}
    </>
  );
}
