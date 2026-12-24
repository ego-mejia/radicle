import { useTranslation } from 'react-i18next';
import { AskBox } from '../../../../components/blocks/AskBox';
import type { Flow } from '../../../../services/api/flows';

type Props = {
  /** The flow to change; without it, the prompt asks for a new one. */
  flow?: Pick<Flow, 'slug' | 'name'>;
  project?: string;
};

/** Writing to the flow (mockup S): Radicle turns what you ask into a prompt for your own
 * Claude, which draws it over MCP. */
export function AskClaude({ flow, project }: Props) {
  const { t } = useTranslation();
  const where = project ? t('flows.ask.inProject', { project }) : t('flows.ask.asTemplate');
  return (
    <AskBox
      floating={Boolean(flow)}
      data-tour="flows.ask"
      label={t(flow ? 'flows.ask.label' : 'flows.ask.labelNew')}
      hint={t(flow ? 'flows.ask.hint' : 'flows.ask.hintNew')}
      copy={t('flows.ask.copy')}
      copied={t(flow ? 'flows.ask.copied' : 'flows.ask.copiedNew')}
      prompt={(text) =>
        t(flow ? 'flows.ask.change' : 'flows.ask.create', {
          name: flow?.name,
          slug: flow?.slug,
          where,
          text,
          interpolation: { escapeValue: false },
        })
      }
    />
  );
}
