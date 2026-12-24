import { useTranslation } from 'react-i18next';
import { Badge } from '../../../../components/ui/Badge';

/** The license of a package, or a warning when GitHub knows none. */
export function PackLicense({ license }: { license: string | null }) {
  const { t } = useTranslation();
  if (license) return <Badge>{license}</Badge>;
  return <Badge tone="warning">{t('skills.link.noLicense')}</Badge>;
}
