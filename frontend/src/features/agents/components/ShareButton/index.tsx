import { Share2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AnchorButton } from '../../../../components/ui/Button';
import { bundleUrl, type BundleKind } from '../../../../services/api/bundles';

type Props = { kind: BundleKind; id: string; name: string };

/** Share: downloads the .radicle file another Radicle imports (ADR 0054). `id` is the agent's
 * handle (agent, prompt) or the skill's slug. */
export function ShareButton({ kind, id, name }: Props) {
  const { t } = useTranslation();
  return (
    <AnchorButton
      href={bundleUrl(kind, id)}
      download
      title={t(`agents.bundle.hint.${kind}`, { name })}
    >
      <Share2 aria-hidden />
      {t('agents.bundle.share')}
    </AnchorButton>
  );
}
