import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ThemeProvider } from 'styled-components';
import { BlockCatalog } from '../../components/blocks/BlockCatalog';
import { BlockView } from '../../components/blocks/BlockView';
import type { Block } from '../../components/blocks/types';
import type { Kit } from '../../services/api/viewBlocks';
import { GlobalStyle } from '../../styles/GlobalStyle';
import { themes } from '../../styles/theme';
import { ChatView, type ChatViewData } from '../ChatView';
import { ChatVisuals } from '../ChatVisuals';
import { openLink, useHost } from '../useHost';
import * as S from './style';

const systemMode = () =>
  window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

/** A view a tool returns as kit blocks, like get_notebook_summary's. */
type View = { title?: string; blocks?: Block[] };

/** The kit's catalog in the chat, for list_view_blocks, or a view made of its blocks: the
 * same components as Docs' pages, in the host's theme and the language the agent asked for. A
 * custom view can also be changed and saved, when the host lets it call tools. */
export function ViewBlocksApp() {
  const { t, i18n } = useTranslation();
  const { context, args, result, can } = useHost();
  const mode = context.theme ?? systemMode();
  const lang = typeof args.lang === 'string' ? args.lang : context.locale;
  useEffect(() => {
    if (lang) void i18n.changeLanguage(lang.slice(0, 2));
  }, [lang, i18n]);

  /** A link to another page: this frame can't open it, and the chat can. */
  const outside = (e: React.MouseEvent) => {
    if (e.defaultPrevented) return;
    const link = (e.target as Element).closest<HTMLAnchorElement>('a[target="_blank"]');
    if (!link || !can.links) return;
    e.preventDefault();
    void openLink(link.href).catch(() => undefined);
  };

  const data = result?.structuredContent as
    (Kit & View & Partial<ChatViewData> & { result?: Kit }) | undefined;
  const kit = data?.result ?? data;
  const view = data?.blocks ? data : null;
  return (
    <ThemeProvider theme={themes[mode]}>
      <GlobalStyle />
      <S.Frame />
      <S.Root data-mode={mode} onClick={outside}>
        {result?.isError ? (
          <S.Message role="alert">{result.content?.[0]?.text}</S.Message>
        ) : can.tools && view?.spec ? (
          <ChatView start={view as ChatViewData} lang={lang} />
        ) : view ? (
          <S.View>
            {view.title ? <S.Title>{view.title}</S.Title> : null}
            {view.blocks?.map((block, i) =>
              block.type === 'visuals' ? (
                <ChatVisuals key={i} items={block.items} can={can} />
              ) : (
                <BlockView key={i} block={block} />
              ),
            )}
          </S.View>
        ) : kit?.items ? (
          <BlockCatalog items={kit.items} groups={kit.groups} />
        ) : (
          <S.Message>{t('blocks.app.waiting')}</S.Message>
        )}
      </S.Root>
    </ThemeProvider>
  );
}
