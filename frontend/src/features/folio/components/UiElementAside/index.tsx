import { useTranslation } from 'react-i18next';
import type { UiElement } from '../../../../services/api/folioUi';
import * as S from './style';

// Only plain colors get a swatch: a token can hold any text, and url() would load it.
const COLOR = /^(#[0-9a-f]{3,8}|(rgb|hsl|hwb|lab|lch|oklab|oklch)a?\([\d\s.,%/a-z-]*\))$/i;

/** Next to a UI element (RAD-193): when to use it, when not, its tokens by day and by night,
 * and how an agent asks for it. */
export function UiElementAside({ element }: { element: UiElement }) {
  const { t } = useTranslation();
  const { use, avoid, tokens, node } = element;
  const lists = [
    ['use', use],
    ['avoid', avoid],
  ] as const;
  return (
    <S.Wrap>
      {lists.map(
        ([key, items]) =>
          items.length > 0 && (
            <section key={key} aria-label={t(`folio.ui.${key}`)}>
              <S.Title>{t(`folio.ui.${key}`)}</S.Title>
              <S.List $avoid={key === 'avoid'}>
                {items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </S.List>
            </section>
          ),
      )}
      {tokens.length > 0 && (
        <section aria-label={t('folio.ui.tokens')}>
          <S.Title>{t('folio.ui.tokens')}</S.Title>
          <S.Tokens>
            {tokens.map((token) => (
              <li key={token.name}>
                <Swatches light={token.light} dark={token.dark} />
                <b>{token.name}</b>
                <span>
                  {token.light}
                  {token.dark !== token.light && ` · ${token.dark}`}
                </span>
              </li>
            ))}
          </S.Tokens>
        </section>
      )}
      <section aria-label={t('folio.ui.agents')}>
        <S.Title>{t('folio.ui.agents')}</S.Title>
        <S.Call>get_ui_element(&quot;{node.slug}&quot;)</S.Call>
      </section>
    </S.Wrap>
  );
}

function Swatches({ light, dark }: { light: string; dark: string }) {
  const colors = [...new Set([light, dark])].filter((c) => COLOR.test(c.trim()));
  return (
    <S.Swatches aria-hidden>
      {colors.map((c) => (
        <i key={c} style={{ background: c }} />
      ))}
    </S.Swatches>
  );
}
