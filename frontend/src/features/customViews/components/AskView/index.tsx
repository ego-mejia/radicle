import { useTranslation } from 'react-i18next';
import { AskBox } from '../../../../components/blocks/AskBox';

type Props = {
  /** The saved view to change; without it, the prompt asks for a new one. */
  view?: { id: string; title: string };
};

/** Asks your own Claude for a view, or to change one: it puts it together over MCP and shows it
 * in the chat. */
export function AskView({ view }: Props) {
  const { t } = useTranslation();
  return (
    <AskBox
      data-tour="views.ask"
      label={t(view ? 'customViews.ask.label' : 'customViews.ask.labelNew')}
      hint={t(view ? 'customViews.ask.hint' : 'customViews.ask.hintNew')}
      prompt={(text) =>
        t(view ? 'customViews.ask.change' : 'customViews.ask.create', {
          title: view?.title,
          id: view?.id,
          text,
          interpolation: { escapeValue: false },
        })
      }
    />
  );
}
