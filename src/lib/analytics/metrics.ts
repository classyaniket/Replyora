import { z } from "zod";
import type { DailyMetric } from "@/types";

const DAY = 86_400_000;
export const dateKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const shiftDate = (date: string, days: number) => dateKey(Date.parse(date) + days * DAY);

export function recentPeriod(days = 14, now = Date.now()) {
  const to = dateKey(now);
  return { from: shiftDate(to, 1 - days), to, automation: "" };
}

const date = z.string().date().refine((v) => v >= "1970-01-01" && v <= dateKey(Date.now()), "Use UTC dates up to today.");
export const periodSchema = z.object({
  from: date,
  to: date,
  automation: z.union([z.string().uuid(), z.literal("")]).default(""),
}).refine(({ from, to }) => from <= to && Date.parse(to) - Date.parse(from) < 366 * DAY, "Choose 1–366 days.");
export type Period = z.infer<typeof periodSchema>;

export function periodFromParams(params: Record<string, unknown>) {
  return periodSchema.safeParse({ ...recentPeriod(), ...params });
}

export function periodQuery(period: Period) {
  const query = new URLSearchParams({ from: period.from, to: period.to });
  if (period.automation) query.set("automation", period.automation);
  return query.toString();
}

type Counts = Record<string, number>;

/** One taxonomy for all consumers. Opening DMs are private replies, not an extra send. */
export function metrics(counts: Counts) {
  const sum = (...events: string[]) => events.reduce((n, event) => n + (counts[event] ?? 0), 0);
  const privateRepliesSent = sum("dm.private_reply_sent", "dm.opening_dm_sent");
  const privateRepliesFailed = sum("dm.private_reply_failed", "dm.opening_dm_failed");
  const mainDmsSent = sum("dm.main_dm_sent", "dm.main_sent", "dm.postback_response_sent");
  const mainDmsFailed = sum("dm.main_dm_failed", "dm.main_failed", "dm.postback_response_failed");
  const followUpsSent = sum("dm.follow_up_dm_sent");
  const followUpsFailed = sum("dm.follow_up_dm_failed");
  return {
    commentsReceived: sum("comment.received"),
    dmsReceived: sum("dm.received"),
    keywordMatches: sum("comment.keyword_matched"),
    automationsTriggered: sum("comment.keyword_matched", "comment.any_matched"),
    privateRepliesSent, privateRepliesFailed,
    openingDmsSent: sum("dm.opening_dm_sent"),
    buttonTaps: sum("dm.postback_received"),
    mainDmsSent, mainDmsFailed,
    followUpsScheduled: sum("follow_up.scheduled"),
    followUpsSent, followUpsFailed,
    followUpsCancelled: sum("follow_up.cancelled"),
    dmsSent: privateRepliesSent + mainDmsSent + followUpsSent,
    dmsFailed: privateRepliesFailed + mainDmsFailed + followUpsFailed,
    publicRepliesSent: sum("dm.public_comment_reply_sent"),
    publicRepliesFailed: sum("dm.public_comment_reply_failed"),
    linkClicks: sum("link.redirect_clicked"),
    duplicateEventsIgnored: sum("queue.duplicate_ignored", "queue.deduped"),
    rateLimitedEvents: sum("rate.limited"),
    retries: sum("queue.retry_scheduled"),
    testBlocked: sum("send.test_blocked"),
    flowsStarted: sum("flow.started"),
    flowsCompleted: sum("flow.completed"),
    flowsFailed: sum("flow.failed"),
    flowsCancelled: sum("flow.cancelled"),
  } satisfies Omit<DailyMetric, "date">;
}
export type Metrics = ReturnType<typeof metrics>;

const countsSchema = z.record(z.number().int().nonnegative());
const reportSchema = z.object({
  days: z.record(countsSchema),
  automations: z.array(z.object({
    id: z.string().uuid(), name: z.string(), status: z.string(), matchMode: z.string(),
    triggerScope: z.string(), counts: countsSchema,
  })),
  breakdowns: z.array(z.object({
    kind: z.enum(["keyword", "media", "resource", "hour", "error", "type"]),
    label: z.string(), n: z.number().int().positive(),
  })),
});

export function buildReport(period: Period, raw: unknown) {
  const { days, automations, breakdowns } = reportSchema.parse(raw);
  const selected = automations.find((a) => a.id === period.automation);
  if (period.automation && !selected) throw new Error("Automation not found.");
  const totals = metrics({});
  const daily: DailyMetric[] = [];
  for (let day = period.from; day <= period.to; day = shiftDate(day, 1)) {
    // Missing buckets only represent zero AFTER a successful aggregate query.
    const row = metrics(days[day] ?? {});
    for (const key of Object.keys(totals) as (keyof Metrics)[]) totals[key] += row[key];
    daily.push({ date: day, ...row });
  }
  const performance = automations.filter((a) => !selected || selected.id === a.id)
    .map(({ counts, ...automation }) => ({ ...automation, ...metrics(counts) }))
    .sort((a, b) => b.automationsTriggered - a.automationsTriggered || b.dmsSent - a.dmsSent);
  return {
    period, daily, totals, performance, breakdowns,
    options: automations.map(({ id, name }) => ({ id, name })),
    previous: metrics(days.previous ?? {}),
    previousFrom: shiftDate(period.from, -daily.length),
    previousTo: shiftDate(period.from, -1),
    eventCount: breakdowns.reduce((n, item) => item.kind === "type" ? n + item.n : n, 0),
  };
}
export type Report = ReturnType<typeof buildReport>;

export function metricsCsv(rows: DailyMetric[], scoped = false) {
  const columns = (Object.keys(metrics({})) as (keyof Metrics)[])
    .filter((key) => !scoped || (key !== "commentsReceived" && key !== "dmsReceived"));
  const header = ["date", ...columns.map((key) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`))];
  // Only ISO dates and numeric aggregates; never export a user-controlled spreadsheet formula.
  return [header, ...rows.map((row) => [row.date, ...columns.map((key) => row[key])])]
    .map((row) => row.join(",")).join("\r\n");
}
