import { Trans } from 'react-i18next';
import type { FolioCover } from '../../../../services/api/folioCovers';
import { galleryName, presetBackground } from './catalog';
import { Gallery } from './components/Gallery';
import * as S from './style';

type Props = {
  cover: FolioCover;
  /** The Unsplash credit over the photo: with its links, as text inside a link (a card),
   * or left out of small previews. */
  credit?: 'links' | 'text' | false;
};

const external = { target: '_blank', rel: 'noopener noreferrer' } as const;

/** A cover filling its box (RAD-186, ADR 0060): a color or a gradient of the palette, an
 * image of the gallery, an uploaded image, or an Unsplash photo shown from Unsplash, over
 * its average color, with the credit its guidelines ask for. */
export function CoverArt({ cover, credit = 'links' }: Props) {
  const gallery = galleryName(cover.preset);
  const background = (cover.preset && presetBackground(cover.preset)) || cover.color;
  return (
    <S.Frame $background={background}>
      <S.Art aria-hidden>
        {gallery && <Gallery name={gallery} />}
        {cover.kind !== 'preset' && cover.url && (
          <img src={cover.url} alt="" loading="lazy" referrerPolicy="no-referrer" />
        )}
      </S.Art>
      {credit && cover.credit && (
        <S.Credit>
          <Trans
            i18nKey="folio.covers.credit"
            values={{ author: cover.credit.author }}
            components={
              credit === 'links'
                ? {
                    author: <a href={cover.credit.author_url} {...external} />,
                    site: <a href={cover.credit.source_url} {...external} />,
                  }
                : { author: <span />, site: <span /> }
            }
          />
        </S.Credit>
      )}
    </S.Frame>
  );
}
