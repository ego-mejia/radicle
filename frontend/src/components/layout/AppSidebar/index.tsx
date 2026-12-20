import type { ComponentProps } from 'react';
import { ThemeProvider } from 'styled-components';
import { inkTheme } from '../../../styles/theme';
import * as S from './style';

/** The sidebar frame. It is ink in both themes (ADR 0047), so everything inside it,
 * menus included, reads the ink tokens. */
export function InkAside(props: ComponentProps<typeof S.Aside>) {
  return (
    <ThemeProvider theme={inkTheme}>
      <S.Aside {...props} />
    </ThemeProvider>
  );
}
