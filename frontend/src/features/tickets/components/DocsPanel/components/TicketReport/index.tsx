import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { PenLine } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../../../components/ui/Button';
import {
  fetchWrittenReports,
  writtenReportKeys,
} from '../../../../../../services/api/folioReports';
import { ReportDialog } from '../../../../../folio/components/ReportDialog';

/** Of a closed ticket (RAD-192): ask Pixel for the page that says what it left done, or see
 * the one that waits for you. A published one is already in the list. */
export function TicketReport({ ticketKey }: { ticketKey: string }) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const { data } = useQuery({
    queryKey: writtenReportKeys.ticket(ticketKey),
    queryFn: () => fetchWrittenReports({ ticket: ticketKey }),
    retry: false,
  });
  if (!data || data.items.length > 0) return null;
  if (data.waiting.length > 0) return <Link to="/approvals">{t('ticket.docs.waiting')}</Link>;
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setAsking(true)}>
        <PenLine aria-hidden />
        {t('folio.reports.document')}
      </Button>
      {asking && (
        <ReportDialog
          of={{ ticket: ticketKey }}
          estimate={data.ticket_estimate}
          onClose={() => setAsking(false)}
        />
      )}
    </>
  );
}
