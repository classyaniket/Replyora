import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { attributedAutomation } from "@/lib/analytics/links";
import { isHttpsUrl } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/links/r/:id
 * Logs a redirect click (first-party) and redirects to the stored HTTPS URL.
 * This is used for honest "link click" analytics (not download proof).
 */
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const id = params.id;
  if (!id || id.length > 100) {
    return new NextResponse("Not found", { status: 404 });
  }

  if (!isSupabaseConfigured()) {
    return new NextResponse("Link tracking is not configured.", { status: 503 });
  }

  const db = getSupabaseAdmin();
  if (!db) return new NextResponse("Service unavailable", { status: 503 });

  const { data } = await db.from("resource_links").select("id, url, label").eq("id", id).maybeSingle();
  if (!data?.url || typeof data.url !== "string") {
    return new NextResponse("Not found", { status: 404 });
  }

  const target = data.url;
  if (!isHttpsUrl(target)) {
    return new NextResponse("Invalid link target.", { status: 400 });
  }

  // Log the click. Best-effort; do not block redirect on logging failure.
  try {
    const click = {
      resource_link_id: id,
      target_url: target,
      user_agent: (req.headers.get("user-agent") ?? "").slice(0, 300),
      referrer: (req.headers.get("referer") ?? "").slice(0, 500),
      ip_hash: null, // do not store raw IP
    };
    const automation = attributedAutomation(id, req.nextUrl.searchParams);
    // The insert, event and counter are atomic. A deleted automation loses attribution only.
    const { error } = await db.from("link_clicks").insert({ ...click, automation_id: automation });
    if (automation && error?.code === "23503") await db.from("link_clicks").insert(click);
  } catch {
    // ignore
  }

  return NextResponse.redirect(target, { status: 302, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}
