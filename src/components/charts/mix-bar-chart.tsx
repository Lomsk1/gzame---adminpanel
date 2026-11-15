import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AdminCard } from "../admin";
import { ADMIN_CHART_COLORS, adminAxisTick, adminChartTooltip } from "./chart-theme";

type Props = {
  title: string;
  rows: { _id: string; count: number }[];
  height?: number;
  labelMap?: Record<string, string>;
};

function shortLabel(raw: string): string {
  if (raw.length <= 10) return raw;
  return `${raw.slice(0, 9)}…`;
}

export function MixBarChart({ title, rows, height = 220, labelMap }: Props) {
  const data = rows.slice(0, 8).map((r) => ({
    key: r._id,
    label: shortLabel(labelMap?.[r._id] ?? r._id),
    count: r.count,
  }));

  // Extra room for tick labels; clip so SVG never paints over siblings.
  const chartHeight = Math.max(height, 200);

  return (
    <AdminCard className="relative z-0 min-w-0 overflow-hidden">
      <h3 className="mb-2 text-sm font-semibold text-admin-text">{title}</h3>
      <div className="relative w-full overflow-hidden" style={{ height: chartHeight }}>
        <ResponsiveContainer width="100%" height={chartHeight} minWidth={0}>
          <BarChart
            data={data}
            margin={{ top: 8, right: 8, left: 0, bottom: 8 }}
          >
            <CartesianGrid stroke="var(--color-admin-border)" strokeDasharray="3 3" opacity={0.5} />
            <XAxis
              dataKey="label"
              tick={adminAxisTick}
              interval={0}
              minTickGap={4}
              tickMargin={6}
              height={28}
            />
            <YAxis tick={adminAxisTick} width={28} allowDecimals={false} />
            <Tooltip {...adminChartTooltip} />
            <Bar dataKey="count" radius={[6, 6, 0, 0]} isAnimationActive={false}>
              {data.map((_, i) => (
                <Cell key={data[i].key} fill={ADMIN_CHART_COLORS[i % ADMIN_CHART_COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </AdminCard>
  );
}
