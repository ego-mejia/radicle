import styled, { type DefaultTheme } from 'styled-components';
import type { NoteBlock } from '../types';

type Tone = NonNullable<NoteBlock['tone']>;

const tone = (theme: DefaultTheme, t: Tone) =>
  ({ info: theme.color.info, ok: theme.color.accent, warn: theme.color.warning })[t];

export const Box = styled.p<{ $tone: Tone }>`
  margin: 0;
  padding: ${({ theme }) => theme.space.sm} ${({ theme }) => theme.space.md};
  border-left: 3px solid ${({ theme, $tone }) => tone(theme, $tone)};
  border-radius: ${({ theme }) => theme.radius.sm};
  background: ${({ theme }) => theme.color.surface2};
  color: ${({ theme }) => theme.color.text};
  font-size: ${({ theme }) => theme.fontSize.md};
  line-height: 1.5;
`;
