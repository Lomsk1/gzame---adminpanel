import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell, Tooltip } from "recharts";
import type { DashboardStats } from "../../types/stats/dashboard";
import { useAdminT } from "../../store/locale/locale";

function funnelLabel(
  name: string,
  t: (key: "funnel.registered" | "funnel.emailVerified" | "funnel.calibrated") => string,
) {
  if (name === "Email Verified") return t("funnel.emailVerified");
  if (name === "Calibrated") return t("funnel.calibrated");
  if (name === "Registered") return t("funnel.registered");
  return name;
}

export const StatusFunnel = ({
  data,
  className = "",
}: {
  data: DashboardStats["funnelData"];
  className?: string;
}) => {
  const { t } = useAdminT();
  const rows = (Array.isArray(data) ? data : []).map((row) => ({
    ...row,
    name: funnelLabel(row.name, t),
  }));

  return (
    <div
      className={`rounded-xl border border-admin-border bg-admin-card p-5 shadow-[var(--shadow-admin-sm)] admin-fade-up ${className}`}
    >
      <h3 className="mb-4 text-xs font-semibold uppercase tracking-wider text-admin-text-muted">
        {t("home.chart.funnelTitle")}
      </h3>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 400, height: 224 }}>
          <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 24 }}>
            <XAxis type="number" hide />
            <YAxis
              dataKey="name"
              type="category"
              tick={{ fill: "var(--color-admin-text)", fontSize: 11 }}
              width={118}
              axisLine={false}
              tickLine={false}
              textAnchor="end"
            />
            <Tooltip
              cursor={{ fill: "transparent" }}
              contentStyle={{
                backgroundColor: "var(--color-admin-panel)",
                border: "1px solid var(--color-admin-border)",
                borderRadius: "12px",
                color: "var(--color-admin-text)",
              }}
              labelStyle={{ color: "var(--color-admin-text-dim)", fontSize: "12px" }}
              itemStyle={{ color: "var(--color-admin-text)", fontSize: "14px", fontWeight: 600 }}
            />
            <Bar dataKey="value" radius={[0, 8, 8, 0]} barSize={28}>
              {rows.map((_entry, index) => (
                <Cell
                  key={index}
                  fill={index === 2 ? "var(--color-admin-success)" : "var(--color-admin-primary)"}
                  opacity={1 - index * 0.2}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
