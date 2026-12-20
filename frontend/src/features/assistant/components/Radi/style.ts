import { MOBILE_BAR } from '../../../../components/layout/MobileBar/style';
import styled from 'styled-components';

export const Button = styled.button`
  position: fixed;
  right: 20px;
  bottom: 20px;

  @media (max-width: 860px) {
    bottom: calc(${MOBILE_BAR} + 12px);
  }
  /* Below the modal overlay (40): an open modal blocks clicks on Radi anyway,
     and on a phone Radi would cover the modal's buttons. */
  z-index: 39;
  width: 64px;
  height: 64px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;

  &:focus-visible {
    outline: 3px solid ${({ theme }) => theme.color.accent};
    outline-offset: 2px;
    border-radius: 50%;
  }

  @media print {
    display: none;
  }
`;

export const Art = styled.span`
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;

  svg {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
`;
