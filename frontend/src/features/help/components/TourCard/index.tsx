import { Download, Link2, Lock, MoreHorizontal, Trash2, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTheme } from 'styled-components';
import { SproutFigure } from '../../../../components/art/SproutFigure';
import { Badge } from '../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../components/ui/Button';
import { Menu } from '../../../../components/ui/Menu';
import { bundleUrl } from '../../../../services/api/bundles';
import type { CustomTour } from '../../../../services/api/tours';
import { Body, Card } from '../../views/HelpView/style';
import { FeatureArt } from '../FeatureArt';
import * as S from './style';

type Props = {
  tour: CustomTour;
  index: number;
  onPlay: () => void;
  onShare: (shared: boolean) => void;
  onLink: () => void;
  onDelete: () => void;
};

/** A tour someone made: what it teaches, whose it is and who sees it. Radi plays it. */
export function TourCard({ tour, index, onPlay, onShare, onLink, onDelete }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const id = `tour-${tour.id}`;
  return (
    <Card aria-labelledby={id}>
      <FeatureArt feature="tour" index={index} />
      <S.More>
        <Menu
          align="end"
          trigger={
            <IconButton label={t('help.tours.more', { name: tour.title })}>
              <MoreHorizontal />
            </IconButton>
          }
          items={[
            ...(tour.can_change
              ? [
                  {
                    key: 'share',
                    label: t(tour.shared ? 'help.tours.unshare' : 'help.tours.share'),
                    icon: tour.shared ? <Lock /> : <Users />,
                    onSelect: () => onShare(!tour.shared),
                  },
                ]
              : []),
            ...(tour.shared
              ? [{ key: 'link', label: t('help.tours.link'), icon: <Link2 />, onSelect: onLink }]
              : []),
            {
              key: 'export',
              label: t('customViews.export'),
              icon: <Download />,
              onSelect: () => window.location.assign(bundleUrl('tour', tour.id)),
            },
            ...(tour.can_change
              ? [
                  { separator: true as const, key: 'sep' },
                  {
                    key: 'delete',
                    label: t('common.delete'),
                    icon: <Trash2 />,
                    danger: true,
                    onSelect: onDelete,
                  },
                ]
              : []),
          ]}
        />
      </S.More>
      <Body>
        <h3 id={id}>{tour.title}</h3>
        {tour.description && <p>{tour.description}</p>}
        <S.Foot>
          <span>{t('help.tours.steps', { count: tour.steps.length })}</span>
          {!tour.mine && <span>{t('help.tours.by', { name: tour.owner.display_name })}</span>}
          {tour.mine && (
            <Badge tone={tour.shared ? 'accent' : 'neutral'}>
              {t(tour.shared ? 'help.tours.everyone' : 'help.tours.onlyYou')}
            </Badge>
          )}
        </S.Foot>
        <Button
          variant="primary"
          aria-describedby={id}
          disabled={!tour.steps.length}
          onClick={onPlay}
        >
          <SproutFigure color={theme.color.radi} greenLeaves size={20} />
          {t('help.ask')}
        </Button>
      </Body>
    </Card>
  );
}
