import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { logEvent } from "@/lib/analytics/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  if (!isSupabaseConfigured()) return NextResponse.json({ ok: false, error: "Supabase is not configured." }, { status: 503 });

  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ ok: false, error: "Supabase admin client unavailable." }, { status: 500 });

  // Find connected accounts.
  const { data: accounts } = await db.from("connected_accounts").select("id, ig_user_id, username").eq("platform", "instagram");
  const ids = (accounts ?? []).map((a) => String((a as { id: string }).id));

  if (ids.length > 0) {
    // Delete tokens (server-only table). 
    await db.from("instagram_tokens").delete().in("account_id", ids);
    // Mark accounts disconnected.
    await db.from("connected_accounts").update({ status: "disconnected", updated_at: new Date().toISOString() }).in("id", ids);
  }

  await logEvent({
    source: "owner_action",
    eventType: "account.disconnected",
    status: "ok",
    summary: "Instagram account disconnected by owner.",
    detail: "Stored tokens were deleted and account marked disconnected.",
  });

  return NextResponse.json({ ok: true });
}
