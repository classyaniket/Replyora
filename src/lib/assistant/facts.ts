import type { Metrics, Report } from "@/lib/analytics/metrics";
import { percent } from "@/lib/utils";

export type Fact = { label: string; value: string | number };
export type Facts = Record<string, Fact>;
export type QueueSnapshot = { pending: number; failed: number };

const labels: Record<keyof Metrics, string> = {
  commentsReceived: "Comments", dmsReceived: "Inbound DMs", automationsTriggered: "Triggers", keywordMatches: "Keyword matches",
  privateRepliesSent: "Private replies", privateRepliesFailed: "Private failures", openingDmsSent: "Opening DMs",
  buttonTaps: "Button taps", mainDmsSent: "Main DMs", mainDmsFailed: "Main failures", dmsSent: "DMs accepted", dmsFailed: "DMs failed",
  publicRepliesSent: "Public replies", publicRepliesFailed: "Public failures", followUpsScheduled: "Follow-ups scheduled",
  followUpsSent: "Follow-ups sent", followUpsFailed: "Follow-ups failed", followUpsCancelled: "Follow-ups cancelled",
  linkClicks: "Redirect requests", duplicateEventsIgnored: "Duplicates", rateLimitedEvents: "Rate limits", retries: "Retries",
  testBlocked: "Test blocks", flowsStarted: "Flows started", flowsCompleted: "Flows completed", flowsFailed: "Flows failed", flowsCancelled: "Flows cancelled",
};

/** Explicit allowlist: never serialize a report, queue row, message, contact, URL or database ID to the provider. */
export function buildFacts(report: Report, queue: QueueSnapshot) {
  const { period, performance } = report;
  const facts: Facts = {};
  function add(key: string, label: string, value: string | number) { facts[key] = { label, value }; }
  add("range", "Selected dates (UTC)", `${period.from} to ${period.to}`);
  add("priorRange", "Prior dates (UTC)", `${report.previousFrom} to ${report.previousTo}`);
  add("scope", "Scope", period.automation ? performance[0].name : "All automations");
  add("events", "Recorded events", report.eventCount);
  add("rules", "Saved rules now", performance.length);
  add("active", "Active rules now", performance.filter((a) => a.status === "active").length);
  add("pending", "Pending jobs now", queue.pending);
  add("blocked", "Failed or dead-letter jobs now", queue.failed);

  for (const [prefix, totals] of [["current", report.totals], ["prior", report.previous]] as const) {
    const title = prefix === "prior" ? "Prior" : "Selected";
    for (const key of Object.keys(labels) as (keyof Metrics)[]) {
      if (period.automation && (key === "commentsReceived" || key === "dmsReceived")) continue;
      add(`${prefix}.${key}`, `${title} · ${labels[key]}`, totals[key]);
    }
    const attempts = totals.dmsSent + totals.dmsFailed;
    if (attempts) add(`${prefix}.acceptance`, `${title} · DM acceptance`, `${percent(totals.dmsSent, attempts)}%`);
  }

  // Keep the model context bounded. Owners can select any single automation or a shorter period.
  performance.slice(0, 15).forEach((a, i) => {
    const key = `rule${i + 1}`;
    add(`${key}.name`, "Automation", a.name);
    add(`${key}.status`, `${a.name} · Status now`, a.status);
    add(`${key}.trigger`, `${a.name} · Rule now`, `${a.triggerScope}, ${a.matchMode}`);
    for (const field of ["automationsTriggered", "dmsSent", "dmsFailed", "buttonTaps", "linkClicks"] as const) {
      add(`${key}.${field}`, `${a.name} · ${labels[field]}`, a[field]);
    }
  });
  report.daily.filter((d) => d.automationsTriggered || d.dmsSent || d.dmsFailed || d.linkClicks || d.buttonTaps)
    .slice(-14).forEach((day, i) => {
      add(`day${i + 1}`, "Daily activity (UTC)", `${day.date}: ${day.automationsTriggered} triggers, ${day.dmsSent} accepted DMs, ${day.dmsFailed} failed DMs, ${day.buttonTaps} taps, ${day.linkClicks} redirects`);
    });
  for (const kind of ["keyword", "hour", "error"] as const) {
    report.breakdowns.filter((b) => b.kind === kind).slice(0, 5).forEach(({ label, n }, i) => {
      const title = kind === "keyword" ? "Keyword triggers" : kind === "hour" ? "Hour (UTC) triggers" : "Error events";
      add(`${kind}${i + 1}`, title, `${label.slice(0, 100)}${kind === "hour" ? ":00 UTC" : ""} · ${n}`);
    });
  }
  return facts;
}

// Bind numerical claims to database values instead of trusting model-generated numbers.
export function resolveAnswer(text: string, facts: Facts) {
  const token = /\{\{([a-zA-Z0-9.]+)\}\}/g;
  const prose = text.replace(token, "");
  if (!text.trim() || text.length > 5000 || /[{}\p{N}]/u.test(prose)) throw new Error("Unbound value");
  const references = new Set<string>();
  const answer = text.trim().replace(token, (_, key: string) => {
    if (!Object.hasOwn(facts, key)) throw new Error("Unknown fact");
    references.add(key);
    return String(facts[key].value);
  });
  if (!references.size || references.size > 24 || answer.length > 6000) throw new Error("Missing or excessive references");
  return { answer, evidence: [...references].map((key) => facts[key]) };
}
