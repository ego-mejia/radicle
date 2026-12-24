import { Copy, KeyRound } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, ButtonLink } from '../../../../components/ui/Button';
import { Tabs } from '../../../../components/ui/Tabs';
import { useCopyText } from '../../../../hooks/useCopyText';
import { HOSTS, mcpUrl, snippet, type Host } from '../../lib/connect';
import * as S from './style';

/** How to add this Radicle to the chat where the blocks are drawn. */
export function ConnectCard() {
  const { t } = useTranslation();
  const copy = useCopyText();
  const [host, setHost] = useState<Host>('orca');
  const text = snippet(host, mcpUrl(), t('uiKit.connect.token'));
  return (
    <S.Card aria-label={t('uiKit.connect.title')} data-tour="ui-kit.connect">
      <h2>{t('uiKit.connect.title')}</h2>
      <p>{t('uiKit.connect.intro')}</p>
      <Tabs
        label={t('uiKit.connect.where')}
        value={host}
        onChange={setHost}
        tabs={HOSTS.map((id) => ({ id, label: t(`uiKit.connect.hosts.${id}`) }))}
      />
      <ol>
        <li>
          {t('uiKit.connect.create')}
          <ButtonLink to="/me" size="sm">
            <KeyRound aria-hidden />
            {t('uiKit.connect.openTokens')}
          </ButtonLink>
        </li>
        <li>
          {t(`uiKit.connect.open.${host}`)}
          <pre tabIndex={0} aria-label={t('uiKit.connect.snippet')}>
            {text}
          </pre>
          <Button size="sm" onClick={() => void copy(text, t('uiKit.connect.copied'))}>
            <Copy aria-hidden />
            {t('uiKit.connect.copy')}
          </Button>
        </li>
        <li>{t(`uiKit.connect.done.${host}`)}</li>
      </ol>
    </S.Card>
  );
}
