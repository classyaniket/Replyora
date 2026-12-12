import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { logEvent } from "@/lib/analytics/log";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { gateMode, graphSchema } from "@/lib/flows/graph";
import { publishingError, readFlow, writeFlow } from "@/lib/flows/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const saveInput = z.object({
  action: z.enum(["draft", "publish", "unpublish"]),
  revision: z.string().min(1).max(50).nullable(),
  graph: graphSchema.optional(),
}).strict();
const conflict = "The flow has changed in another tab. Reload before saving.";
function fail(error: string, status: number) { return NextResponse.json({ ok: false, error }, { status }); }

export async function PUT(req: NextRequest, { params: { id } }: { params: { id: string } }) {
  if (!await getSession()) return fail("Sign in first.", 401);
  const db = getSupabaseAdmin();
  if (!db) return fail("Supabase is not configured.", 503);
  if (!z.string().uuid().safeParse(id).success) return fail("Invalid automation ID.", 400);
  if (!req.headers.get("content-type")?.startsWith("application/json")) return fail("Expected JSON.", 415);
  if (Number(req.headers.get("content-length")) > 256 * 1024) return fail("Flow is too large.", 413);
  const parsed = saveInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0].message, 400);
  const { action, revision, graph } = parsed.data;
  try {
    const { data: rule, error } = await db.from("automations")
      .select("name, trigger_scope, post_id, match_mode, keywords, follow_gate_enabled, follow_gate_mode").eq("id", id).maybeSingle();
    if (error) throw new Error();
    if (!rule) return fail("Automation not found.", 404);
    const existing = await readFlow(id);
    if ((existing?.revision ?? null) !== revision) return fail(conflict, 409);
    const draft = action === "unpublish" ? existing?.draft : graph;
    if (!draft) return fail("A flow is required.", 400);
    if (action === "publish") {
      if (rule.trigger_scope === "specific_post" && !rule.post_id) return fail("Set a media ID on the automation first.", 422);
      if (rule.match_mode === "keywords" && !rule.keywords.length) return fail("Add keywords on the automation first.", 422);
      const problem = await publishingError(draft, id, gateMode(rule.follow_gate_enabled, rule.follow_gate_mode));
      if (problem) return fail(problem, 422);
    }
    const published = action === "publish" ? draft : action === "draft" ? existing?.published ?? null : null;
    const publishedAt = action === "publish" ? new Date().toISOString() : action === "draft" ? existing?.publishedAt ?? null : null;
    const saved = await writeFlow(id, revision, { draft, published, publishedAt });
    if (!saved) return fail(conflict, 409);
    const event = action === "publish" ? "published" : action === "draft" ? "draft_saved" : "unpublished";
    await logEvent({ source: "owner_action", status: "ok", eventType: `flow.${event}`, automationId: id,
      automationName: rule.name, summary: `Flow ${event.replace("_", " ")}.` });
    return NextResponse.json({ ok: true, revision: saved, publishedAt });
  } catch {
    return fail("Flow storage unavailable. Check your connection and migrations.", 503);
  }
}
