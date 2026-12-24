import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '../../../../components/ui/Input';
import { Modal } from '../../../../components/ui/Modal';
import { useDebounced } from '../../../../hooks/useDebounced';
import * as S from './style';

export type Option = { id: string; label: string; title: string; icon?: React.ReactNode };

type Props = {
  title: string;
  /** Accessible name and hint of the search box. */
  search: string;
  queryKey: readonly unknown[];
  find: (text: string) => Promise<Option[]>;
  busy: boolean;
  onPick: (option: Option) => void;
  onClose: () => void;
};

/** Search and click to link: a ticket for an issue, or an issue for a ticket. */
export function PickDialog({ title, search, queryKey, find, busy, onPick, onClose }: Props) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const wanted = useDebounced(text.trim(), 200);
  const { data, isFetching } = useQuery({
    queryKey: [...queryKey, wanted],
    queryFn: () => find(wanted),
    placeholderData: (before) => before,
  });
  return (
    <Modal open onOpenChange={(open) => !open && onClose()} title={title}>
      <Input
        autoFocus
        aria-label={search}
        placeholder={search}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <S.List aria-busy={isFetching}>
        {data?.map((option) => (
          <li key={option.id}>
            <button type="button" disabled={busy} onClick={() => onPick(option)}>
              {option.icon}
              <code>{option.label}</code>
              <span>{option.title}</span>
            </button>
          </li>
        ))}
        {data?.length === 0 && <S.Empty>{t('github.nothingFound')}</S.Empty>}
      </S.List>
    </Modal>
  );
}
