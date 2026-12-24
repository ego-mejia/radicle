import { render } from '@testing-library/react';
import { ThemeProvider } from 'styled-components';
import { describe, expect, it } from 'vitest';
import { themes } from '../../../../styles/theme';
import { VisualThumb } from '.';
import { svgPicture } from './svgPicture';

const draw = (block: { type: string; attrs: Record<string, unknown> } | null, image?: string) =>
  render(
    <ThemeProvider theme={themes.light}>
      <VisualThumb
        kind="diagram"
        label="How a payment goes"
        block={block}
        image={image}
        diagram={(source) => (source ? <i>{source}</i> : null)}
      />
    </ThemeProvider>,
  ).container;

describe('VisualThumb', () => {
  it('draws an SVG as a picture with the colors of the theme, and HTML in its sandbox', () => {
    const svg =
      '<svg viewBox="0 0 320 80"><rect fill="var(--rdc-accent)"/><script>x()</script></svg>';
    const picture = draw({ type: 'visual', attrs: { code: svg } }).querySelector('img');
    const inside = decodeURIComponent(picture?.src ?? '');
    expect(inside).toContain(`--rdc-accent:${themes.light.color.accent}`);
    expect(inside).toContain('width="320" height="80"');
    expect(inside).toContain('xmlns="http://www.w3.org/2000/svg"');

    const html = draw({ type: 'visual', attrs: { code: '<p>Hi</p><svg></svg>' } });
    expect(html.querySelector('iframe')).toHaveAttribute('sandbox', 'allow-scripts');
    expect(svgPicture('<svg></svg><p>Hi</p>', themes.dark, false)).toBeNull();
  });

  it('asks the place it is in to draw a diagram, and shows an image from its address', () => {
    const diagram = draw({ type: 'diagram', attrs: { source: 'graph TD; A-->B' } });
    expect(diagram).toHaveTextContent('graph TD; A-->B');
    const image = draw({ type: 'image', attrs: { assetId: 'a1' } }, 'data:image/webp;base64,x');
    expect(image.querySelector('img')).toHaveAttribute('src', 'data:image/webp;base64,x');
  });

  it('shows the icon of its kind when there is nothing to draw', () => {
    expect(draw(null).querySelector('svg.lucide')).toBeInTheDocument();
    const chart = draw({ type: 'chart', attrs: { kind: 'bar', data: null } });
    expect(chart.querySelector('svg.lucide')).toBeInTheDocument();
  });
});
