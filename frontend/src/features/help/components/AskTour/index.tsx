import { useTranslation } from 'react-i18next';
import { AskBox } from '../../../../components/blocks/AskBox';

/** Asks your own Claude for a tour of how something is done (RAD-211). It leaves it in Help. */
export function AskTour() {
  const { t } = useTranslation();
  return (
    <AskBox
      data-tour="help.ask"
      label={t('help.tours.askLabel')}
      hint={t('help.tours.askHint')}
      prompt={(text) => t('help.tours.askPrompt', { text, interpolation: { escapeValue: false } })}
    />
  );
}
