import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../../../components/ui/Button';
import { FormError } from '../../../../../../components/ui/Field';
import { Input } from '../../../../../../components/ui/Input';
import { Spinner } from '../../../../../../components/ui/Spinner';
import { useErrorMessage } from '../../../../../../hooks/useErrorMessage';
import { coverKeys, searchUnsplash } from '../../../../../../services/api/folioCovers';
import * as Picker from '../../style';
import * as S from './style';

type Props = {
  disabled: boolean;
  onChoose: (photoId: string) => void;
};

/** Photos of Unsplash by words, each with its author's credit. It asks only when you
 * search: the key has an hourly limit. */
export function UnsplashSearch({ disabled, onChoose }: Props) {
  const { t } = useTranslation();
  const errorMessage = useErrorMessage();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const photos = useQuery({
    queryKey: coverKeys.photos(query),
    queryFn: () => searchUnsplash(query),
    enabled: query !== '',
    staleTime: Infinity,
    retry: false,
  });

  return (
    <>
      <S.Search
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(text.trim());
        }}
      >
        <Input
          aria-label={t('folio.covers.unsplash.label')}
          placeholder={t('folio.covers.unsplash.placeholder')}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Button type="submit" disabled={!text.trim()}>
          {t('folio.covers.unsplash.search')}
        </Button>
      </S.Search>
      {photos.isFetching && <Spinner />}
      {photos.error && <FormError>{errorMessage(photos.error)}</FormError>}
      {photos.data?.length === 0 && <S.Note>{t('folio.covers.unsplash.none', { query })}</S.Note>}
      {photos.data && photos.data.length > 0 && (
        <Picker.Swatches>
          {photos.data.map((photo) => (
            <S.Photo key={photo.id}>
              <Picker.Swatch
                type="button"
                disabled={disabled}
                aria-label={photo.description || t('folio.covers.unsplash.by', photo)}
                onClick={() => onChoose(photo.id)}
              >
                <S.Thumb $color={photo.color}>
                  <img src={photo.thumb_url} alt="" loading="lazy" referrerPolicy="no-referrer" />
                </S.Thumb>
              </Picker.Swatch>
              <a href={photo.author_url} target="_blank" rel="noopener noreferrer">
                {photo.author}
              </a>
            </S.Photo>
          ))}
        </Picker.Swatches>
      )}
      <S.Note>{t('folio.covers.unsplash.note')}</S.Note>
    </>
  );
}
