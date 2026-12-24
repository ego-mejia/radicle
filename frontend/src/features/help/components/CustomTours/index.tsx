import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '../../../../components/ui/ConfirmDialog';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import { useToast } from '../../../../hooks/useToast';
import {
  type CustomTour,
  deleteCustomTour,
  fetchCustomTours,
  shareCustomTour,
  tourKeys,
} from '../../../../services/api/tours';
import { playTour } from '../../../assistant/lib/open';
import { Heading, Mosaic } from '../../views/HelpView/style';
import { TourCard } from '../TourCard';

type Props = {
  /** The tour to play on arrival, from its link. */
  play?: string;
};

/** The tours your Claude and the others made (RAD-211), before the ones of each feature. */
export function CustomTours({ play }: Props) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const [deleting, setDeleting] = useState<CustomTour | null>(null);
  const started = useRef<string>();
  const { data: tours } = useQuery({ queryKey: tourKeys.list, queryFn: fetchCustomTours });
  const onError = (e: unknown) => toast(errorMessage(e), 'error');
  const refresh = () => client.invalidateQueries({ queryKey: tourKeys.list });
  const share = useMutation({
    mutationFn: (tour: CustomTour) => shareCustomTour(tour.id, !tour.shared),
    onSuccess: (saved) => {
      toast(t(saved.shared ? 'help.tours.nowEveryone' : 'help.tours.nowOnlyOwner'));
      return refresh();
    },
    onError,
  });
  const remove = useMutation({
    mutationFn: (tour: CustomTour) => deleteCustomTour(tour.id),
    onSuccess: () => {
      toast(t('help.tours.deleted'));
      return refresh();
    },
    onError,
  });

  useEffect(() => {
    if (!play) started.current = undefined;
    if (!play || !tours || started.current === play) return;
    started.current = play;
    const tour = tours.find((x) => x.id === play);
    // Without the link's part first: going back to Help doesn't play it again.
    void navigate({ to: '/help', search: {}, replace: true }).then(() => {
      if (tour) playTour(tour.steps);
      else toast(t('help.tours.notFound'), 'error');
    });
  }, [play, tours, navigate, toast, t]);

  const copyLink = async (tour: CustomTour) => {
    await navigator.clipboard.writeText(`${window.location.origin}/help?tour=${tour.id}`);
    toast(t('help.tours.linkCopied'));
  };
  if (!tours?.length) return null;
  return (
    <>
      <section aria-labelledby="help-tours">
        <Heading id="help-tours">{t('help.tours.title')}</Heading>
        <Mosaic aria-label={t('help.tours.title')}>
          {tours.map((tour, i) => (
            <li key={tour.id}>
              <TourCard
                tour={tour}
                index={i}
                onPlay={() => playTour(tour.steps)}
                onShare={() => share.mutate(tour)}
                onLink={() => void copyLink(tour)}
                onDelete={() => setDeleting(tour)}
              />
            </li>
          ))}
        </Mosaic>
      </section>
      <ConfirmDialog
        open={Boolean(deleting)}
        title={t('help.tours.deleteTitle', { name: deleting?.title })}
        message={t(deleting?.shared ? 'help.tours.deleteShared' : 'help.tours.deleteHelp')}
        confirmLabel={t('common.delete')}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting);
          setDeleting(null);
        }}
      />
    </>
  );
}
