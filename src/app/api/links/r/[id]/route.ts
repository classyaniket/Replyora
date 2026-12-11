import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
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
    await db.from("link_clicks").insert({
      resource_link_id: id,
      target_url: target,
      user_agent: (req.headers.get("user-agent") ?? "").slice(0, 300),
      referrer: (req.headers.get("referer") ?? "").slice(0, 500),
      ip_hash: null, // do not store raw IP
    });
    // Increment counter (best-effort).
    try {
      await db.rpc("increment_resource_clicks", { link_id: id });
    } catch {
      // fallback: ignore if RPC not present
    }
  } catch {
    // ignore
  }

  return NextResponse.redirect(target, { status: 302 });
}
