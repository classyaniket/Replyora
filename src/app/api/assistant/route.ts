import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { readReport } from "@/lib/analytics/report";
import { buildFacts } from "@/lib/assistant/facts";
import { assistantConfig, assistantInput, requestAnswer } from "@/lib/assistant/provider";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failure(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status });
}

export async function POST(req: NextRequest) {
  if (!await getSession()) return failure("Sign in to use the assistant.", 401);
  const config = assistantConfig();
  const db = getSupabaseAdmin();
  if (!config || !db) return failure("Configure Supabase and the AI provider first.", 503);
  if (!req.headers.get("content-type")?.startsWith("application/json")) return failure("Expected JSON.", 415);
  if (Number(req.headers.get("content-length")) > 20_000) return failure("Request too large.", 413);
  const parsed = assistantInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return failure("Check the question and report filters.", 400);
  const { period } = parsed.data;
  async function jobs(statuses: string[]) {
    let query = db!.from("send_queue").select("id", { head: true, count: "exact" }).in("status", statuses);
    if (period.automation) query = query.eq("automation_id", period.automation);
    const { count, error } = await query;
    if (error || count === null) throw new Error("Queue unavailable");
    return count;
  }
  let facts;
  try {
    const [report, pending, failed] = await Promise.all([
      readReport(period), jobs(["queued", "retry", "processing"]), jobs(["failed", "dead_letter"]),
    ]);
    facts = buildFacts(report, { pending, failed });
  } catch {
    return failure("Could not read this report. Check the database and selected automation. No question was sent.", 503);
  }
  const asOf = new Date().toISOString();
  try {
    const signal = AbortSignal.any([req.signal, AbortSignal.timeout(20_000)]);
    const result = await requestAnswer(parsed.data, facts, config, signal);
    return NextResponse.json({ ok: true, ...result, asOf }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    // Do not expose upstream error bodies, prompts, credentials or private analytics in logs.
    return failure("No verifiable answer was returned. Try a narrower question or check your provider settings.", 502);
  }
}
