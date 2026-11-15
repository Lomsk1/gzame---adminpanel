import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { AdminCard } from "../admin";

export type KpiItem = {
  key: string;
  label: string;
  value: string | number;
  hint?: string;
  /** e.g. "+12%" WoW */
  delta?: string;
  spark?: number[];
  accent?: string;
};

type Props = {
  items: KpiItem[];
};

export function KpiSparkStrip({ items }: Props) {
  return (
    <div className="relative z-0 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
      {items.map((item) => (
        <AdminCard
          key={item.key}
          className="relative isolate min-w-0 overflow-hidden !p-3.5"
        >
          <div className="relative z-10 min-h-[4.25rem] pr-1 pb-1">
            <p className="line-clamp-2 text-[10px] font-bold uppercase leading-snug tracking-wide text-admin-text-dim">
              {item.label}
            </p>
            <p className="mt-1.5 truncate text-xl font-bold tabular-nums text-admin-text">
              {item.value}
            </p>
            <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-1.5">
              {item.delta ? (
                <span
                  className={`shrink-0 font-mono text-[10px] font-semibold ${
                    item.delta.startsWith("-")
                      ? "text-admin-error"
                      : item.delta.startsWith("+")
                        ? "text-admin-success"
                        : "text-admin-text-muted"
                  }`}
                >
                  {item.delta}
                </span>
              ) : null}
              {item.hint ? (
                <p className="min-w-0 truncate text-[10px] text-admin-text-muted">
                  {item.hint}
                </p>
              ) : null}
            </div>
          </div>
          {item.spark && item.spark.length > 1 ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-0 h-8 overflow-hidden opacity-45">
              <ResponsiveContainer width="100%" height={32} minWidth={0}>
                <AreaChart data={item.spark.map((v, i) => ({ i, v }))}>
                  <Area
                    type="monotone"
                    dataKey="v"
                    stroke={item.accent ?? "#1E6B59"}
                    fill={item.accent ?? "#1E6B59"}
                    fillOpacity={0.2}
                    strokeWidth={1.5}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : null}
        </AdminCard>
      ))}
    </div>
  );
}
