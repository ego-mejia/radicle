import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ThemeProvider } from 'styled-components';
import { BlockCatalog } from '../../components/blocks/BlockCatalog';
import type { Kit } from '../../services/api/viewBlocks';
import { GlobalStyle } from '../../styles/GlobalStyle';
import { themes } from '../../styles/theme';
import { useHost } from '../useHost';
import * as S from './style';

const systemMode = () =>
  window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

/** The kit's catalog in the chat, for list_view_blocks: the same component as Docs' page,
 * in the host's theme and the language the agent asked for. */
export function ViewBlocksApp() {
  const { t, i18n } = useTranslation();
  const { context, args, result } = useHost();
  const mode = context.theme ?? systemMode();
  const lang = typeof args.lang === 'string' ? args.lang : context.locale;
  useEffect(() => {
    if (lang) void i18n.changeLanguage(lang.slice(0, 2));
  }, [lang, i18n]);

  const data = result?.structuredContent as (Kit & { result?: Kit }) | undefined;
  const kit = data?.result ?? data;
  return (
    <ThemeProvider theme={themes[mode]}>
      <GlobalStyle />
      <S.Frame />
      <S.Root data-mode={mode}>
        {result?.isError ? (
          <S.Message role="alert">{result.content?.[0]?.text}</S.Message>
        ) : kit?.items ? (
          <BlockCatalog items={kit.items} groups={kit.groups} />
        ) : (
          <S.Message>{t('blocks.app.waiting')}</S.Message>
        )}
      </S.Root>
    </ThemeProvider>
  );
}
