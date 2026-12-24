import type { ChartData, Series } from '../types';

/** The kit's bars and line blocks as a chart's table: labels down, one column per series. */
export function seriesData(x: string[], series: Series[]): ChartData {
  const rows = x.map((label, i) => [label, ...series.map((s) => s.values[i] ?? 0)]);
  return [['', ...series.map((s) => s.name)], ...rows];
}
