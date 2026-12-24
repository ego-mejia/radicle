import styled from 'styled-components';

export const Frame = styled.div<{ $background: string | null }>`
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: ${({ theme, $background }) => $background ?? theme.color.surface2};
`;

export const Art = styled.div`
  position: absolute;
  inset: 0;

  svg,
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;

// Over any photo, day or night: light text with a shadow.
export const Credit = styled.p`
  position: absolute;
  left: ${({ theme }) => theme.space.md};
  bottom: ${({ theme }) => theme.space.sm};
  margin: 0;
  color: ${({ theme }) => theme.color.heroText};
  font-size: ${({ theme }) => theme.fontSize.xs};
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);

  a {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
`;
