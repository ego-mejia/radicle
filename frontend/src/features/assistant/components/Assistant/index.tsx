import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../../../hooks/useToast';
import { helpKeys, markSeen } from '../../../../services/api/help';
import { OPEN_RADI, playTour, setTour, useTour } from '../../lib/open';
import { Radi, type RadiMood } from '../Radi';
import { type ChatLine, RadiChat } from '../RadiChat';
import { TourPlayer } from '../TourPlayer';

/** Radi, the help chat and his tours. Lives once in the app shell. */
export function Assistant() {
  const { t } = useTranslation();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [mood, setMood] = useState<RadiMood>('idle');
  const [lines, setLines] = useState<ChatLine[]>([]);
  const tour = useTour();
  const seen = useMutation({
    mutationFn: markSeen,
    onSuccess: () => {
      toast(t('help.done'));
      return queryClient.invalidateQueries({ queryKey: helpKeys.all });
    },
  });
  useEffect(() => {
    const show = () => {
      setTour(null);
      setOpen(true);
    };
    window.addEventListener(OPEN_RADI, show);
    return () => window.removeEventListener(OPEN_RADI, show);
  }, []);
  return (
    <>
      {open && !tour && (
        <RadiChat
          lines={lines}
          setLines={setLines}
          onClose={() => setOpen(false)}
          onMood={setMood}
          onTour={(steps) => playTour(steps, { chat: true })}
        />
      )}
      {tour && (
        <TourPlayer
          steps={tour.steps}
          index={tour.index}
          onIndex={(index) => setTour({ ...tour, index })}
          onDone={(finished) => {
            setTour(null);
            setOpen(Boolean(tour.chat));
            if (tour.chat) setMood('answered');
            if (tour.feature && finished) seen.mutate(tour.feature);
          }}
        />
      )}
      <Radi
        open={open}
        mood={tour ? 'listening' : open ? mood : 'idle'}
        onClick={() => {
          setTour(null);
          setOpen(!open);
        }}
      />
    </>
  );
}
