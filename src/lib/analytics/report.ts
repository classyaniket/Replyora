import { requireSupabaseAdmin } from "@/lib/supabase/admin";
import { buildReport, periodSchema, shiftDate, type Period } from "./metrics";

export async function readReport(input: Period) {
  const period = periodSchema.parse(input);
  const db = requireSupabaseAdmin();
  const { data, error } = await db.rpc("replyora_analytics", {
    p_start: period.from, p_end: period.to, p_automation: period.automation || null,
  });
  if (error) throw new Error("Event aggregates unavailable.");
  return buildReport(period, data);
}

export const eventPageSize = 25;
export async function readEventPage(period: Period, page: number, type?: string, status?: string) {
  let query = requireSupabaseAdmin().from("event_logs")
    .select("id, created_at, event_type, status, summary, automation_id, automation_name", { count: "exact" })
    .gte("created_at", period.from + "T00:00:00Z")
    .lt("created_at", shiftDate(period.to, 1) + "T00:00:00Z")
    .order("created_at", { ascending: false }).order("id", { ascending: false });
  if (period.automation) query = query.eq("automation_id", period.automation);
  if (type) query = query.eq("event_type", type);
  if (status) query = query.eq("status", status);
  const { data, error, count } = await query.range((page - 1) * eventPageSize, page * eventPageSize - 1);
  if (error || !data || count == null) throw new Error("Event log unavailable.");
  return { events: data, count };
}
