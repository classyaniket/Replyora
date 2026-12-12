const DAY = 86_400_000;

// Meta timestamps may be Unix seconds, milliseconds or ISO. Never start a new
// permission window from job processing time, a delay or a retry.
export function windowEnd(timestamp: string | null | undefined, kind: "comment" | "interaction", now = Date.now()) {
  if (!timestamp) return null;
  const time = /^\d{10,13}$/.test(timestamp)
    ? Number(timestamp) * (timestamp.length === 10 ? 1000 : 1)
    : Date.parse(timestamp);
  const end = Math.min(time, now) + (kind === "comment" ? 7 * DAY : DAY);
  if (!Number.isFinite(time) || time > now + 60_000 || end <= now) return null;
  return new Date(end).toISOString();
}
