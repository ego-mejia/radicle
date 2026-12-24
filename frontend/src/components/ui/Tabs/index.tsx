import { useEffect, useRef } from 'react';
import * as S from './style';

type Tab<T extends string> = { id: T; label: string; count?: number };

type Props<T extends string> = {
  tabs: Tab<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  /** data-tour prefix for Radi's tours: `${tour}.${id}`. */
  tour?: string;
};

export function Tabs<T extends string>({ tabs, value, onChange, label, tour }: Props<T>) {
  const list = useRef<HTMLDivElement>(null);
  // On a phone the row scrolls: a page may open on a tab that is out of sight.
  useEffect(() => {
    const row = list.current;
    const on = row?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!row || !on) return;
    const start = on.offsetLeft - row.offsetLeft;
    if (start < row.scrollLeft) row.scrollLeft = start;
    else if (start + on.offsetWidth > row.scrollLeft + row.clientWidth)
      row.scrollLeft = start + on.offsetWidth - row.clientWidth;
  }, [value]);
  return (
    <S.List ref={list} role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <S.Tab
          key={tab.id}
          role="tab"
          aria-selected={tab.id === value}
          data-tour={tour ? `${tour}.${tab.id}` : undefined}
          $active={tab.id === value}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {tab.count !== undefined && <S.Count>{tab.count}</S.Count>}
        </S.Tab>
      ))}
    </S.List>
  );
}
