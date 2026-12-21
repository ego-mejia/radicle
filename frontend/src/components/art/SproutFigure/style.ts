import styled from 'styled-components';

export const Figure = styled.span<{ $size: number }>`
  display: inline-flex;
  flex-shrink: 0;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;

  svg {
    width: 100%;
    height: 100%;
    overflow: visible;
  }
`;
