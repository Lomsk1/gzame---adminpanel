import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AdminCard } from "../admin";
import { adminAxisTick, adminChartTooltip } from "./chart-theme";

type Props = {
  title: string;
  series: { bucket: string; signups: number }[];
  height?: number;
};

export function SignupSeriesChart({ title, series, height = 220 }: Props) {
  const data = series.map((r) => ({
    ...r,
    label: r.bucket.slice(5),
  }));

  return (
    <AdminCard className="relative z-0 overflow-hidden">
      <h3 className="mb-3 text-sm font-semibold text-admin-text">{title}</h3>
      <div className="relative w-full overflow-hidden" style={{ height }}>
        <ResponsiveContainer width="100%" height={height} minWidth={0}>
          <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="signupFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#1E6B59" stopOpacity={0.45} />
                <stop offset="100%" stopColor="#1E6B59" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--color-admin-border)" strokeDasharray="3 3" opacity={0.5} />
            <XAxis dataKey="label" tick={adminAxisTick} interval="preserveStartEnd" minTickGap={24} />
            <YAxis tick={adminAxisTick} width={32} allowDecimals={false} />
            <Tooltip {...adminChartTooltip} />
            <Area
              type="monotone"
              dataKey="signups"
              stroke="#1E6B59"
              strokeWidth={2}
              fill="url(#signupFill)"
              name="Signups"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </AdminCard>
  );
}
