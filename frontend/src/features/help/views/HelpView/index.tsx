import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTheme } from 'styled-components';
import { SproutFigure } from '../../../../components/art/SproutFigure';
import { Button } from '../../../../components/ui/Button';
import { LoadFailed } from '../../../../components/ui/LoadFailed';
import { PageTitle } from '../../../../components/ui/PageTitle';
import { PageSpinner } from '../../../../components/ui/Spinner';
import { fetchFeatures, helpKeys } from '../../../../services/api/help';
import { playTour } from '../../../assistant/lib/open';
import { FeatureArt } from '../../components/FeatureArt';
import * as S from './style';

/** /help: what Radicle does, a card per feature. Radi walks you through each one on the real
 * screen, and the ones you finish stay marked (RAD-184, mockup S). */
export function HelpView() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const lang = i18n.language;
  const features = useQuery({
    queryKey: helpKeys.features(lang),
    queryFn: () => fetchFeatures(lang),
  });
  if (features.isPending) return <PageSpinner />;
  if (!features.data) {
    return (
      <LoadFailed
        error={features.error}
        notFound={t('help.failed')}
        onRetry={() => void features.refetch()}
      />
    );
  }
  const total = features.data.length;
  const seen = features.data.filter((f) => f.seen).length;
  const count = t('help.seenCount', { seen, total });
  return (
    <S.Page>
      <PageTitle
        title={t('help.heading')}
        subtitle={t('help.intro')}
        actions={
          <S.Progress>
            <span>{count}</span>
            <progress value={seen} max={total} aria-label={count} />
          </S.Progress>
        }
      />
      <S.Mosaic aria-label={t('help.title')}>
        {features.data.map((f, i) => (
          <li key={f.key}>
            <S.Card aria-labelledby={`help-${f.key}`}>
              <FeatureArt feature={f.key} index={i} />
              {f.seen && (
                <S.Seen>
                  <Check aria-hidden />
                  {t('help.seen')}
                </S.Seen>
              )}
              <S.Body>
                <h2 id={`help-${f.key}`}>{f.title}</h2>
                <p>{f.what}</p>
                <p>
                  <b>{t('help.how')}</b> {f.how}
                </p>
                <Button
                  variant={f.seen ? 'secondary' : 'primary'}
                  aria-describedby={`help-${f.key}`}
                  onClick={() => playTour(f.tour, f.key)}
                >
                  <SproutFigure color={theme.color.radi} greenLeaves size={20} />
                  {t(f.seen ? 'help.again' : 'help.ask')}
                </Button>
              </S.Body>
            </S.Card>
          </li>
        ))}
      </S.Mosaic>
    </S.Page>
  );
}
