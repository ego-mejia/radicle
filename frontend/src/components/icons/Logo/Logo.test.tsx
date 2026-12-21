import { render, screen } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { describe, expect, it } from 'vitest';
import { lightTheme } from '../../../styles/theme';
import { Logo } from '.';

describe('Logo', () => {
  it('is the app icon: Radi sprouting on a lima tile', () => {
    render(
      <ThemeProvider theme={lightTheme}>
        <Logo size={26} />
        <Logo size={34} />
      </ThemeProvider>,
    );
    const [logo, other] = screen.getAllByRole('img', { name: 'Gumball Factory' });
    expect(logo).toHaveAttribute('width', '26');
    expect(logo!.querySelectorAll('.badge')).toHaveLength(1);
    expect(logo!.querySelectorAll('.sprout path')).toHaveLength(3);
    expect(logo!.querySelectorAll('.seed')).toHaveLength(1);
    expect(logo!.querySelectorAll('.eye')).toHaveLength(2);
    // Two logos on one page keep their own gradients.
    const fill = (svg: Element) => svg.querySelector('.badge')!.getAttribute('fill');
    expect(fill(logo!)).not.toBe(fill(other!));
  });
});
