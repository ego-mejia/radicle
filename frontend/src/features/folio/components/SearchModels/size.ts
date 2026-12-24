/** 470 MB, 1.1 GB: what a model takes on disk. */
export function modelSize(bytes: number, locale: string): string {
  const gb = bytes >= 1e9;
  const value = new Intl.NumberFormat(locale, { maximumFractionDigits: gb ? 1 : 0 });
  return `${value.format(gb ? bytes / 1e9 : bytes / 1e6)} ${gb ? 'GB' : 'MB'}`;
}
