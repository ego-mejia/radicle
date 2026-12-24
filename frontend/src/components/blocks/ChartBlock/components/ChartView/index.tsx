import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from 'styled-components';
import type { ChartData } from '../../../types';

export type ChartKind = 'bar' | 'line' | 'area' | 'pie';

type Props = {
  kind: ChartKind;
  data: ChartData;
  /** Bars on top of each other instead of side by side. */
  stacked?: boolean;
  /** A dashed line at this value, e.g. a weekly target. */
  goal?: number | null;
  /** Only the drawing, this tall: a picture of the chart for a card. */
  mini?: number;
};

/** Recharts for a chart block; loaded on its own chunk when a page or view has a chart. */
export default function ChartView({ kind, data, stacked = false, goal = null, mini }: Props) {
  const theme = useTheme();
  const c = theme.color;
  const palette = [c.accent, c.info, c.violet, c.warning, c.danger, c.catDone, c.textMuted];
  const [header, ...body] = data;
  const series = (header ?? []).slice(1).map(String);
  const rows = body.map((r) =>
    Object.fromEntries([['label', String(r[0])], ...series.map((s, i) => [s, r[i + 1]])]),
  );
  // Three tickets have no 2.25 in between.
  const whole = body.every((r) => r.slice(1).every((v) => Number.isInteger(Number(v))));
  // Text keeps the text color; the swatch next to it carries the series color (lime text on
  // white is unreadable, ADR 0053).
  const tooltip = (
    <Tooltip
      contentStyle={{ background: c.surface, borderColor: c.border, color: c.text }}
      itemStyle={{ color: c.text }}
    />
  );
  const legend = <Legend formatter={(value) => <span style={{ color: c.text }}>{value}</span>} />;
  const still = { isAnimationActive: !mini };
  const axes = mini ? null : (
    <>
      <CartesianGrid stroke={c.border} strokeDasharray="3 3" />
      <XAxis dataKey="label" stroke={c.textMuted} fontSize={11} />
      <YAxis stroke={c.textMuted} fontSize={11} allowDecimals={!whole} />
      {tooltip}
      {series.length > 1 ? legend : null}
      {goal !== null ? (
        <ReferenceLine
          y={goal}
          stroke={c.warning}
          strokeDasharray="4 4"
          ifOverflow="extendDomain"
        />
      ) : null}
    </>
  );

  return (
    <ResponsiveContainer width="100%" height={mini ?? 280}>
      {kind === 'pie' ? (
        <PieChart>
          {mini ? null : tooltip}
          {mini ? null : legend}
          <Pie {...still} data={rows} dataKey={series[0]} nameKey="label" outerRadius="80%">
            {rows.map((_, i) => (
              <Cell key={i} fill={palette[i % palette.length]} stroke={c.surface} />
            ))}
          </Pie>
        </PieChart>
      ) : kind === 'line' ? (
        <LineChart data={rows}>
          {axes}
          {series.map((s, i) => (
            <Line
              key={s}
              {...still}
              dataKey={s}
              stroke={palette[i % palette.length]}
              strokeWidth={2}
            />
          ))}
        </LineChart>
      ) : kind === 'area' ? (
        <AreaChart data={rows}>
          {axes}
          {series.map((s, i) => (
            <Area
              key={s}
              {...still}
              dataKey={s}
              stroke={palette[i % palette.length]}
              fill={palette[i % palette.length]}
              fillOpacity={0.25}
            />
          ))}
        </AreaChart>
      ) : (
        <BarChart data={rows}>
          {axes}
          {series.map((s, i) => (
            <Bar
              key={s}
              {...still}
              dataKey={s}
              fill={palette[i % palette.length]}
              stackId={stacked ? 'all' : undefined}
            />
          ))}
        </BarChart>
      )}
    </ResponsiveContainer>
  );
}
