import { useQuery } from '@tanstack/react-query';
import { ImageUp } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { FormError } from '../../../../components/ui/Field';
import { Modal } from '../../../../components/ui/Modal';
import { Tabs } from '../../../../components/ui/Tabs';
import { useErrorMessage } from '../../../../hooks/useErrorMessage';
import {
  coverKeys,
  fetchCoverOptions,
  type CoverKind,
  type FolioCover,
  type FolioCoverIn,
} from '../../../../services/api/folioCovers';
import { pickFiles } from '../../hooks/pickFiles';
import { CoverArt } from '../CoverArt';
import { UnsplashSearch } from './components/UnsplashSearch';
import * as S from './style';

type Tab = CoverKind | 'upload' | 'unsplash';

type Props = {
  onOpenChange: (open: boolean) => void;
  /** What the space or the page has now. */
  current: FolioCover | null;
  /** Saves the choice; null removes the cover. */
  onChoose: (choice: FolioCoverIn | null) => Promise<void>;
  /** Uploads an image to the space or the page, before choosing it. */
  upload: (file: File) => Promise<{ id: string }>;
};

const preset = (key: string): FolioCover => ({
  kind: 'preset',
  preset: key,
  url: null,
  color: null,
  description: null,
  credit: null,
});

/** Choose a cover (RAD-186): a color, a gradient, an image that comes with Radicle, your
 * own, or an Unsplash photo when an admin turned it on. A choice is saved as you make it. */
export function CoverPicker({ onOpenChange, current, onChoose, upload }: Props) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const options = useQuery({ queryKey: coverKeys.options, queryFn: fetchCoverOptions });
  const [tab, setTab] = useState<Tab>('color');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const choose = (choice: FolioCoverIn | null) => run(() => onChoose(choice));
  const uploadOne = (file: File | undefined) => {
    if (file) void run(async () => onChoose({ asset_id: (await upload(file)).id }));
  };

  const tabs: Tab[] = ['color', 'gradient', 'gallery', 'upload'];
  if (options.data?.unsplash) tabs.push('unsplash');

  return (
    <Modal
      open
      onOpenChange={onOpenChange}
      title={t('folio.covers.title')}
      width={640}
      footer={
        <>
          {current && (
            <Button disabled={busy} onClick={() => void choose(null)}>
              {t('folio.covers.remove')}
            </Button>
          )}
          <Button variant="primary" onClick={() => onOpenChange(false)}>
            {t('common.done')}
          </Button>
        </>
      }
    >
      <Tabs<Tab>
        label={t('folio.covers.title')}
        value={tab}
        onChange={(id) => {
          setTab(id);
          setError(null);
        }}
        tabs={tabs.map((id) => ({ id, label: t(`folio.covers.tab.${id}`) }))}
      />
      {options.error && <FormError>{errorMessage(options.error)}</FormError>}
      {tab === 'upload' ? (
        <S.Drop
          type="button"
          disabled={busy}
          onClick={() => void pickFiles('image/*', false).then(([file]) => uploadOne(file))}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            uploadOne(e.dataTransfer.files[0]);
          }}
        >
          <ImageUp aria-hidden />
          {t(busy ? 'folio.covers.uploading' : 'folio.covers.upload')}
        </S.Drop>
      ) : tab === 'unsplash' ? (
        <UnsplashSearch disabled={busy} onChoose={(id) => void choose({ unsplash_id: id })} />
      ) : (
        <S.Swatches>
          {options.data?.presets
            .filter((p) => p.kind === tab)
            .map((p) => (
              <S.Swatch
                key={p.key}
                type="button"
                disabled={busy}
                aria-pressed={current?.preset === p.key}
                onClick={() => void choose({ preset: p.key })}
              >
                <S.Preview>
                  <CoverArt cover={preset(p.key)} />
                </S.Preview>
                {t(`folio.covers.names.${p.key}`)}
              </S.Swatch>
            ))}
        </S.Swatches>
      )}
      {error && <FormError>{error}</FormError>}
    </Modal>
  );
}
