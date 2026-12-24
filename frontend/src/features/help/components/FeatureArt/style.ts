import styled, { css } from 'styled-components';
import { CURSOR_FILL } from '../../../assistant/lib/tour';

export const Stage = styled.div<{ $tint: 'accent' | 'info' | 'violet' | 'warning' }>`
  display: grid;
  place-items: center;
  height: 132px;
  background: ${({ theme, $tint }) =>
    $tint === 'accent'
      ? theme.color.accentSoft
      : `color-mix(in srgb, ${theme.color[$tint]} 12%, ${theme.color.surface})`};
`;

export const Team = styled.div`
  display: flex;
  align-items: flex-end;
  gap: 6px;
`;

export const Drawing = styled.svg`
  width: 100%;
  max-width: 260px;
  height: 116px;

  text {
    fill: ${({ theme }) => theme.color.onAccent};
    font: 800 13px ${({ theme }) => theme.fonts.title};
    text-anchor: middle;
  }
  .mono {
    fill: ${({ theme }) => theme.color.text};
    font: 600 10px ${({ theme }) => theme.fonts.mono};
    text-anchor: start;
  }

  ${({ theme: { color } }) => css`
    path {
      fill: none;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .win {
      fill: ${color.surface};
      stroke: ${color.border};
    }
    .col,
    .tint {
      fill: ${color.surface2};
      stroke: ${color.border};
    }
    .tint {
      stroke: none;
    }
    .soft {
      fill: ${color.border};
    }
    .ink {
      fill: ${color.text};
      opacity: 0.8;
    }
    .lime {
      fill: ${color.accentFill};
    }
    .card {
      fill: ${color.surface};
      stroke: ${color.accentFill};
      stroke-width: 2.5;
    }
    .blue {
      fill: ${color.info};
      opacity: 0.75;
    }
    .violet {
      fill: ${color.violet};
      opacity: 0.7;
    }
    .amber {
      fill: ${color.warning};
      opacity: 0.75;
    }
    .red {
      fill: ${color.danger};
      opacity: 0.6;
    }
    .green {
      fill: ${color.green};
      opacity: 0.8;
    }
    .less {
      fill: ${color.danger};
      opacity: 0.12;
    }
    .more {
      fill: ${color.green};
      opacity: 0.16;
    }
    .knob {
      fill: ${color.onAccent};
    }
    .dot {
      fill: ${color.surface};
      stroke: ${color.textMuted};
      stroke-width: 3;
    }
    .ring,
    .box {
      fill: ${color.surface};
      stroke: ${color.textMuted};
      stroke-width: 1.5;
    }
    .tick {
      stroke: ${color.onAccent};
      stroke-width: 1.8;
    }
    .big {
      stroke-width: 4;
    }
    .leaf {
      fill: ${color.onAccent};
      stroke: ${color.onAccent};
      stroke-width: 2.5;
    }
    .flow,
    .dash,
    .plus {
      stroke: ${color.textMuted};
      stroke-width: 2;
    }
    .dash {
      stroke-dasharray: 3 5;
    }
    .stop {
      fill: ${color.surface};
    }
    /* A real pointer: white, in light and dark. */
    .hand {
      fill: ${CURSOR_FILL};
      stroke: ${color.onAccent};
      stroke-width: 1.8;
    }
    .grid {
      stroke: ${color.border};
    }
    .now {
      stroke: ${color.danger};
      stroke-dasharray: 3 3;
    }
    .bars {
      stroke: ${color.info};
      stroke-width: 7;
      stroke-linecap: butt;
      opacity: 0.8;
    }
    .line {
      stroke: ${color.violet};
      stroke-width: 2.5;
    }
    .ringed {
      fill: none;
      stroke: ${color.border};
      stroke-width: 6;
    }
    .part {
      stroke: ${color.accentFill};
      stroke-dasharray: 36 57;
    }
  `}
`;
