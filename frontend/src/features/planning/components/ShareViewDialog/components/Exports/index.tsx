import { FileSpreadsheet, Image } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../../../components/ui/Button';
import { useToast } from '../../../../../../hooks/useToast';
import type { PlanView } from '../../../../../../services/api/planningViews';
import { drawTable } from '../../../../lib/tableImage';
import { cells, saveFile, toCsv } from '../../../../lib/tableText';
import { Row, Text } from '../../style';

/** The rows you see, as a CSV for a spreadsheet or as an image to paste anywhere. */
export function Exports({ view }: { view: PlanView }) {
  const { t } = useTranslation();
  const toast = useToast();
  const csv = () => {
    const text = toCsv(cells(view, t, 'data'));
    saveFile(new Blob([text], { type: 'text/csv;charset=utf-8' }), `${view.name}.csv`);
  };
  const image = async () => {
    try {
      saveFile(await drawTable(view.name, cells(view, t, 'text')), `${view.name}.png`);
    } catch {
      toast(t('planning.share.noImage'), 'error');
    }
  };
  return (
    <Row>
      <Text as="span">{t('planning.share.export')}</Text>
      <Button size="sm" disabled={!view.rows.length} onClick={csv}>
        <FileSpreadsheet aria-hidden />
        CSV
      </Button>
      <Button size="sm" disabled={!view.rows.length} onClick={() => void image()}>
        <Image aria-hidden />
        {t('planning.share.image')}
      </Button>
    </Row>
  );
}
