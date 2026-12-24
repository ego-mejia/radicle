import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Check, X } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useDebounced } from '../../../../hooks/useDebounced';
import { fetchTagCatalog, suggestTags, tagKeys } from '../../../../services/api/tags';
import { tagTitle } from '../../../../lib/tagCatalog';
import type { TagDraft } from '../../../../services/api/types';
import { TagsField } from '../../../tickets/components/FieldsPanel/components/TagsField';
import * as S from './style';

type Props = {
  project: string;
  tags: string[];
  onChange: (tags: string[]) => void;
  /** The ticket as it is being written: the rules look at it. */
  draft: Omit<TagDraft, 'tags'>;
  disabled?: boolean;
  id?: string;
};

/**
 * Tags of a ticket, with the project's catalog: each tag shows what it means and its rules,
 * and the rules Radicle checks suggest tags (ADR 0059). It never asks a model.
 */
export function TagPicker({ project, tags, onChange, draft, disabled, id }: Props) {
  const { t } = useTranslation();
  const listId = useId();
  const { data: catalog } = useQuery({
    queryKey: tagKeys.catalog(project),
    queryFn: () => fetchTagCatalog(project),
    enabled: Boolean(project),
  });
  const entries = catalog?.entries ?? [];
  const checks = entries.some((e) => e.checked.some(Boolean));
  const body = useDebounced<TagDraft>({ ...draft, tags }, 300);
  const { data: result } = useQuery({
    queryKey: tagKeys.suggest(project, body),
    queryFn: () => suggestTags(project, body),
    enabled: Boolean(project) && checks && !disabled,
    placeholderData: keepPreviousData,
  });
  const titles = Object.fromEntries(entries.map((e) => [e.tag, tagTitle(e)]));
  const suggested = (result?.suggested ?? []).filter((tag) => !tags.includes(tag));
  const holds = new Map(result?.tags.map((c) => [c.tag, c.rules.map((r) => r.holds)]) ?? []);
  const add = (tag: string) => !tags.includes(tag) && onChange([...tags, tag]);

  return (
    <S.Picker>
      <S.Chips>
        <TagsField
          tags={tags}
          onChange={onChange}
          disabled={disabled}
          titles={titles}
          listId={listId}
          id={id}
        />
      </S.Chips>
      <datalist id={listId}>
        {entries.map((e) => (
          <option key={e.tag} value={e.tag} label={e.description} />
        ))}
      </datalist>
      {!disabled && suggested.length > 0 && (
        <S.Suggested aria-label={t('tagCatalog.picker.suggested')}>
          {suggested.map((tag) => {
            const check = result?.tags.find((c) => c.tag === tag);
            const met = (check?.rules ?? []).filter((r) => r.holds).map((r) => r.text);
            return (
              <S.Suggestion
                key={tag}
                type="button"
                title={t('tagCatalog.picker.because', { rules: met.join(' · ') })}
                onClick={() => add(tag)}
              >
                + {tag}
              </S.Suggestion>
            );
          })}
          <small>{t('tagCatalog.picker.suggested')}</small>
        </S.Suggested>
      )}
      {entries.length > 0 && (
        <S.Catalog>
          <summary>{t('tagCatalog.picker.catalog', { count: entries.length })}</summary>
          <ul>
            {entries.map((e) => (
              <li key={e.tag}>
                <S.Head>
                  <S.Add
                    type="button"
                    disabled={disabled || tags.includes(e.tag)}
                    aria-label={t('tagCatalog.picker.add', { tag: e.tag })}
                    onClick={() => add(e.tag)}
                  >
                    #{e.tag}
                  </S.Add>
                  <span>{e.description}</span>
                </S.Head>
                <S.Rules>
                  {e.rules.map((rule, i) => {
                    const state = holds.get(e.tag)?.[i];
                    return (
                      <li key={`${i}-${rule}`}>
                        {rule}
                        {state === true && (
                          <Check className="holds" aria-label={t('tagCatalog.picker.holds')} />
                        )}
                        {state === false && (
                          <X className="fails" aria-label={t('tagCatalog.picker.fails')} />
                        )}
                      </li>
                    );
                  })}
                </S.Rules>
              </li>
            ))}
          </ul>
        </S.Catalog>
      )}
    </S.Picker>
  );
}
