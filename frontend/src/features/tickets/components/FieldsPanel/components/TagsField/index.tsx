import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as S from './style';

type Props = {
  tags: string[];
  onChange: (tags: string[]) => void;
  disabled?: boolean;
  /** What each tag means, shown on hover (from the tag catalog). */
  titles?: Record<string, string>;
  /** A <datalist> of tags to offer while typing. */
  listId?: string;
  id?: string;
};

export function TagsField({ tags, onChange, disabled, titles, listId, id }: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const add = () => {
    const tag = draft.trim().replace(/^#/, '').toLowerCase();
    setDraft('');
    if (tag && !tags.includes(tag)) onChange([...tags, tag]);
  };
  return (
    <>
      {tags.map((tag) => (
        <S.Tag key={tag} title={titles?.[tag]}>
          #{tag}
          {!disabled && (
            <button
              type="button"
              aria-label={`${t('common.remove')} #${tag}`}
              onClick={() => onChange(tags.filter((x) => x !== tag))}
            >
              ×
            </button>
          )}
        </S.Tag>
      ))}
      {!disabled && (
        <S.Add
          id={id}
          list={listId}
          value={draft}
          placeholder={`+ ${t('ticket.addTag')}`}
          aria-label={t('ticket.addTag')}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={add}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add();
            }
          }}
        />
      )}
    </>
  );
}
