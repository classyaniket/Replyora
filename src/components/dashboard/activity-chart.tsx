"use client";

import { useState } from "react";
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

const views = [
  { label: "Trigger activity", first: "automationsTriggered", second: "privateRepliesSent", names: ["Triggered", "Private replies sent"] },
  { label: "DM outcomes", first: "dmsSent", second: "dmsFailed", names: ["Accepted", "Failed"] },
  { label: "Engagement", first: "buttonTaps", second: "linkClicks", names: ["Taps", "Redirects"] },
  { label: "Flow activity", first: "flowsStarted", second: "flowsCompleted", names: ["Started", "Completed"] },
  { label: "Follow-ups", first: "followUpsScheduled", second: "followUpsSent", names: ["Scheduled", "Sent"] },
  { label: "Queue health", first: "retries", second: "rateLimitedEvents", names: ["Retries", "Rate limits"] },
] as const;

export function ActivityChart({ data, interactive = false }: { data: DailyMetric[]; interactive?: boolean }) {
  const [index, setIndex] = useState(0);
  const view = views[index];
  const chartData = data.map((d) => ({
    ...d,
    label: shortDate(d.date),
  }));

  return (
    <>
      {interactive && <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {view.names.map((name, i) => <span key={name} className="inline-flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${i === 0 ? "bg-[#6a5cff]" : "bg-[#2abf90]"}`} />{name}
          </span>)}
        </div>
        <select aria-label="Chart series" className="input h-9 w-auto text-xs" value={index} onChange={(e) => setIndex(Number(e.target.value))}>
          {views.map((v, i) => <option key={v.label} value={i}>{v.label}</option>)}
        </select>
      </div>}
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
              dataKey={view.first}
              name={view.names[0]}
              isAnimationActive={false}
              dot={data.length === 1}
              stroke="#6a5cff"
              strokeWidth={2}
              fill="url(#colorTriggered)"
            />
            <Area
              type="monotone"
              dataKey={view.second}
              name={view.names[1]}
              isAnimationActive={false}
              dot={data.length === 1}
              stroke="#2abf90"
              strokeDasharray="6 3"
              strokeWidth={2}
              fill="url(#colorSent)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}
