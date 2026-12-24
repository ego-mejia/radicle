import { Copy } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../../../components/ui/Button';
import { useThemeMode } from '../../../../hooks/useThemeMode';
import { useToast } from '../../../../hooks/useToast';
import type { UiElement } from '../../../../services/api/folioUi';
import type { ThemeMode } from '../../../../styles/theme';
import { DocContent } from '../DocContent';
import type { DocNode } from '../DocContent/anchors';
import { VisualFrame } from '../VisualFrame';
import * as S from './style';

const NORMAL = 'normal';
/** The states with a name in every language; the others show as their CSS says. */
const KNOWN = [NORMAL, 'hover', 'focus', 'active', 'disabled', 'selected', 'loading', 'error'];

/** A published UI element (RAD-193): how it looks by day and by night in each state, the
 * code to copy, its variants, and whatever else its page says. */
export function UiElementView({ element }: { element: UiElement }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { mode: pageMode } = useThemeMode();
  const [picked, setMode] = useState<ThemeMode | null>(null);
  const [state, setState] = useState(NORMAL);
  const mode = picked ?? pageMode;
  const { preview, code, variants, states } = element;
  const copy = (text: string) =>
    void navigator.clipboard.writeText(text).then(() => toast(t('common.copied')));
  const stateName = (s: string) => (KNOWN.includes(s) ? t(`folio.ui.states.${s}`) : s);
  return (
    <S.Wrap>
      {preview && (
        <S.Card aria-label={t('folio.ui.preview')}>
          <S.Head>
            <h2>{t('folio.ui.preview')}</h2>
            <S.Segments role="group" aria-label={t('folio.ui.mode')}>
              {(['light', 'dark'] as const).map((m) => (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}>
                  {t(`folio.ui.${m}`)}
                </button>
              ))}
            </S.Segments>
          </S.Head>
          <S.Stage $mode={mode}>
            <VisualFrame
              code={preview.code}
              description={preview.description || element.node.title}
              mode={mode}
              state={state === NORMAL ? undefined : state}
            />
          </S.Stage>
          {states.length > 0 && (
            <S.States>
              <span id="ui-states">{t('folio.ui.state')}</span>
              <S.Segments role="group" aria-labelledby="ui-states">
                {[NORMAL, ...states].map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={state === s}
                    onClick={() => setState(s)}
                  >
                    {stateName(s)}
                  </button>
                ))}
              </S.Segments>
            </S.States>
          )}
        </S.Card>
      )}
      {code.map((c, i) => (
        <S.Card key={i} aria-label={t('folio.ui.code')}>
          <S.Head>
            <h2>{t('folio.ui.code')}</h2>
            {c.language && <S.Language>{c.language}</S.Language>}
            <Button size="sm" onClick={() => copy(c.code)}>
              <Copy aria-hidden />
              {t('common.copy')}
            </Button>
          </S.Head>
          <S.Code tabIndex={0}>
            <code>{c.code}</code>
          </S.Code>
        </S.Card>
      ))}
      {variants.length > 0 && (
        <S.Card aria-label={t('folio.ui.variants')}>
          <h2>{t('folio.ui.variants')}</h2>
          <ul>
            {variants.map((v) => (
              <li key={v}>{v}</li>
            ))}
          </ul>
        </S.Card>
      )}
      {element.notes && <DocContent doc={element.notes as DocNode} size="large" />}
    </S.Wrap>
  );
}
