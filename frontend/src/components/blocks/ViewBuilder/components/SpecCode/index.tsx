import { Copy } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../ui/Button';
import type { ComposedView } from '../../../spec';
import { Hint, Panel, PanelTitle } from '../../style';
import * as S from './style';

/** How the view was put together, as an agent sends it to compose_view. */
export function SpecCode({ view }: { view: ComposedView }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const { title, range, query, spec } = view;
  const code = JSON.stringify({ title, range, ...(query ? { query } : {}), blocks: spec }, null, 2);
  return (
    <Panel>
      <S.Head>
        <PanelTitle>{t('blocks.builder.how')}</PanelTitle>
        <Button
          size="sm"
          onClick={() => void navigator.clipboard.writeText(code).then(() => setCopied(true))}
        >
          <Copy aria-hidden />
          {t(copied ? 'blocks.builder.copied' : 'blocks.builder.copy')}
        </Button>
      </S.Head>
      <Hint>{t('blocks.builder.howHint')}</Hint>
      <S.Code tabIndex={0} aria-label={t('blocks.builder.how')}>
        {code}
      </S.Code>
    </Panel>
  );
}
