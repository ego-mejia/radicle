import { CalendarDays, GitBranch, Link2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Note } from '../../../../services/api/notebook';
import { addDays, dueKey, shortDay } from '../../lib/groups';
import { localDay } from '../../../../lib/format';
import * as S from './style';

type Props = { note: Note; today: string; children?: React.ReactNode };

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

/** One entry of the notebook: its text and, under it, its date, ticket, branch, links,
 * tags and images. `children` is what opens under it (its actions). */
export function NoteRow({ note, today, children }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? 'en';
  const closed = note.closed_at !== null;
  const due = dueKey(note.due_date, today);
  const closedDay = closed ? localDay(note.closed_at!) : '';
  const when = closed
    ? closedDay === today
      ? t('notebook.closedToday')
      : closedDay === addDays(today, -1)
        ? t('notebook.closedYesterday')
        : t('notebook.closedOn', { day: shortDay(closedDay, lang) })
    : !note.due_date
      ? t('notebook.due.none')
      : due === 'late'
        ? t('notebook.due.late', { day: shortDay(note.due_date, lang) })
        : note.due_date === today
          ? t('notebook.due.today')
          : note.due_date === addDays(today, 1)
            ? t('notebook.due.tomorrow')
            : shortDay(note.due_date, lang);
  return (
    <S.Row $closed={closed}>
      <S.Text>{note.text}</S.Text>
      <S.Meta>
        <S.Due $tone={closed ? 'neutral' : due}>
          <CalendarDays aria-hidden />
          {when}
        </S.Due>
        {note.started_at && !closed && <S.Started>{t('notebook.started')}</S.Started>}
        {note.ticket && (
          <S.TicketChip to={`/t/${note.ticket.key}`}>
            {note.ticket.key} · {note.ticket.status}
          </S.TicketChip>
        )}
        {note.branch && (
          <S.Chip>
            <GitBranch aria-hidden />
            <code>{note.branch}</code>
          </S.Chip>
        )}
        {note.links.map((url) => (
          <S.Chip key={url} as="a" href={url} target="_blank" rel="noreferrer" $link>
            <Link2 aria-hidden />
            {host(url)}
          </S.Chip>
        ))}
        {note.tags.map((tag) => (
          <S.Chip key={tag}>#{tag}</S.Chip>
        ))}
        {note.images.map((image) => (
          <S.Thumb key={image.id} href={image.url} target="_blank" rel="noreferrer">
            <img src={image.url} alt={image.filename} loading="lazy" />
          </S.Thumb>
        ))}
      </S.Meta>
      {children}
    </S.Row>
  );
}
