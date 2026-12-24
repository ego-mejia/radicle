import { lightTheme } from '../../../styles/theme';

const C = lightTheme.color;
const FONT = lightTheme.fonts.ui;
const ROW = 44;
const PAD = 16;
const MARGIN = 32;
const TITLE = 72;
const MAX_CELL = 320;

/** The table as a PNG at twice its size, in the light theme: it is made to be pasted in a
 * document or a chat. */
export async function drawTable(title: string, table: string[][]): Promise<Blob> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');
  await document.fonts?.ready;
  const font = (header: boolean, first: boolean) =>
    `${header || first ? 600 : 400} ${header ? 13 : 15}px ${FONT}`;
  const widths = table[0]!.map((_, i) =>
    Math.min(
      MAX_CELL,
      Math.max(
        ...table.map((row, r) => {
          ctx.font = font(r === 0, i === 0);
          return ctx.measureText(row[i]!).width;
        }),
      ) +
        PAD * 2,
    ),
  );
  const width = widths.reduce((a, b) => a + b, 0);
  canvas.width = (width + MARGIN * 2) * 2;
  canvas.height = (TITLE + ROW * table.length + MARGIN) * 2;
  ctx.scale(2, 2);
  ctx.fillStyle = C.surface;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = C.accentFill;
  ctx.fillRect(MARGIN, 27, 5, 22);
  ctx.fillStyle = C.text;
  ctx.font = `800 22px ${lightTheme.fonts.title}`;
  ctx.fillText(title, MARGIN + 14, 39, width - 14);

  table.forEach((row, r) => {
    const top = TITLE + r * ROW;
    if (r === 0) {
      ctx.fillStyle = C.surface2;
      ctx.fillRect(MARGIN, top, width, ROW);
    }
    ctx.fillStyle = C.border;
    ctx.fillRect(MARGIN, top + ROW - 1, width, 1);
    let left = MARGIN;
    row.forEach((text, i) => {
      ctx.fillStyle = r === 0 ? C.textMuted : C.text;
      ctx.font = font(r === 0, i === 0);
      ctx.fillText(text, left + PAD, top + ROW / 2, widths[i]! - PAD * 2);
      left += widths[i]!;
    });
  });
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No image'))), 'image/png'),
  );
}
