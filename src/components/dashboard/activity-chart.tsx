"use client";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import type { DailyMetric } from "@/types";

function shortDate(date: string) {
  const d = new Date(date + "T00:00:00");
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function ActivityChart({ data }: { data: DailyMetric[] }) {
  const chartData = data.map((d) => ({
    ...d,
    label: shortDate(d.date),
  }));

  return (
    <div className="h-[280px] w-full sm:h-[320px]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
          <defs>
            <linearGradient id="colorTriggered" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#6a5cff" stopOpacity={0.25} />
              <stop offset="95%" stopColor="#6a5cff" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="colorSent" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#2abf90" stopOpacity={0.2} />
              <stop offset="95%" stopColor="#2abf90" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="4 4" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12, fill: "var(--fg-subtle)" }}
            minTickGap={24}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 12, fill: "var(--fg-subtle)" }}
            width={36}
            allowDecimals={false}
          />
          <Tooltip
            contentStyle={{
              borderRadius: 12,
              border: "1px solid var(--border)",
              background: "var(--bg-elevated)",
              boxShadow: "0 8px 24px rgba(16,23,42,0.08)",
              fontSize: 13,
            }}
            labelStyle={{ color: "var(--fg)", fontWeight: 600, marginBottom: 4 }}
          />
          <Area
            type="monotone"
            dataKey="automationsTriggered"
            name="Triggered"
            stroke="#6a5cff"
            strokeWidth={2}
            fill="url(#colorTriggered)"
          />
          <Area
            type="monotone"
            dataKey="privateRepliesSent"
            name="Private replies sent"
            stroke="#2abf90"
            strokeWidth={2}
            fill="url(#colorSent)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
