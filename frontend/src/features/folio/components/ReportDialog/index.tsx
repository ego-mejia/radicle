import { useTranslation } from 'react-i18next';
import { AskAgent } from '../../../../components/blocks/AskAgent';
import type { Fact } from '../../../../components/ui/Facts';
import { useMe } from '../../../../hooks/useMe';
import type { WrittenReports } from '../../../../services/api/folioReports';

type Props = {
  /** A closed ticket, or how a project is going from one day to another. */
  of: { ticket: string } | { project: string; start: string; end: string };
  about?: Fact;
  estimate?: WrittenReports['ticket_estimate'];
  error?: unknown;
  onClose: () => void;
};

/** Before asking Pixel for a report (RAD-192): what it costs and the prompt. */
export function ReportDialog({ of, about, estimate, error, onClose }: Props) {
  const { t } = useTranslation();
  const owner = useMe().handle;
  const kind = 'ticket' in of ? 'ticket' : 'project';
  return (
    <AskAgent
      title={t(`folio.reports.${kind}.title`, of)}
      intro={t(`folio.reports.${kind}.intro`, of)}
      prompt={`${t('folio.reports.prompt')} ${t(`folio.reports.${kind}.prompt`, { ...of, owner })} ${t('folio.reports.decide')}`}
      note={t('folio.reports.note')}
      about={'ticket' in of ? { value: of.ticket, label: t('folio.reports.ticket.about') } : about}
      estimate={estimate}
      error={error}
      onClose={onClose}
    />
  );
}
