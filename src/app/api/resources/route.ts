import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { listResources } from "@/lib/data";
import { isHttpsUrl } from "@/lib/utils";
import { randomUUID } from "crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  const result = await listResources();
  return NextResponse.json({ ok: true, ...result });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  if (!isSupabaseConfigured()) return NextResponse.json({ ok: false, error: "Supabase is not configured." }, { status: 503 });

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 }); }
  const b = (body ?? {}) as Record<string, unknown>;
  const label = typeof b.label === "string" ? b.label.trim().slice(0, 160) : "";
  const url = typeof b.url === "string" ? b.url.trim().slice(0, 2000) : "";
  const category = typeof b.category === "string" ? b.category.trim().slice(0, 80) : "";
  const notes = typeof b.notes === "string" ? b.notes.trim().slice(0, 500) : "";

  if (!label) return NextResponse.json({ ok: false, error: "Label is required." }, { status: 400 });
  if (!url || !isHttpsUrl(url)) return NextResponse.json({ ok: false, error: "A valid HTTPS URL is required." }, { status: 400 });

  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ ok: false, error: "Supabase admin client unavailable." }, { status: 500 });

  const row = {
    id: randomUUID(),
    label,
    url,
    category: category || null,
    notes: notes || null,
    clicks: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await db.from("resource_links").insert(row).select("id").single();
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: data.id });
}
