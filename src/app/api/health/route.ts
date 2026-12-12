import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  isSupabaseConfigured,
  isMetaConfigured,
  isOwnerAuthConfigured,
  isTokenEncryptionConfigured,
  env,
} from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  const checks = {
    ownerAuthConfigured: isOwnerAuthConfigured(),
    supabaseConfigured: isSupabaseConfigured(),
    metaConfigured: isMetaConfigured(),
    tokenEncryptionConfigured: isTokenEncryptionConfigured(),
    webhookVerifyTokenConfigured: Boolean(env.server.metaWebhookVerifyToken),
    appSecretConfigured: Boolean(env.server.metaAppSecret),
    cronSecretConfigured: Boolean(env.server.cronSecret),
    forceTestMode: env.server.forceTestMode,
  };

  let db: { ok: boolean; error?: string; latencyMs?: number } = { ok: false, error: "Not configured" };
  let queueDepth = 0;
  let deadLetterCount = 0;
  let lastWebhookAt: string | null = null;
  let lastSuccessfulSendAt: string | null = null;
  let connectedAccount: Record<string, unknown> | null = null;

  if (isSupabaseConfigured()) {
    const admin = getSupabaseAdmin();
    if (admin) {
      const t0 = Date.now();
      const ping = await admin.from("automations").select("id", { count: "exact", head: true });
      db = ping.error
        ? { ok: false, error: ping.error.message, latencyMs: Date.now() - t0 }
        : { ok: true, latencyMs: Date.now() - t0 };

      const q = await admin.from("send_queue").select("id", { count: "exact", head: true }).in("status", ["queued", "retry", "processing"]);
      queueDepth = q.count ?? 0;

      const dl = await admin.from("send_queue").select("id", { count: "exact", head: true }).in("status", ["dead_letter", "failed"]);
      deadLetterCount = dl.count ?? 0;

      const lastWh = await admin.from("processed_webhook_events").select("created_at").order("created_at", { ascending: false }).limit(1).maybeSingle();
      lastWebhookAt = (lastWh.data?.created_at as string | undefined) ?? null;

      const lastSend = await admin.from("send_queue").select("sent_at").eq("status", "sent").order("sent_at", { ascending: false }).limit(1).maybeSingle();
      lastSuccessfulSendAt = (lastSend.data?.sent_at as string | undefined) ?? null;

      const acct = await admin
        .from("connected_accounts")
        .select("ig_user_id, username, name, account_type, status, token_expires_at, granted_scopes, connected_at, last_checked_at")
        .eq("status", "connected")
        .order("connected_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      connectedAccount = (acct.data as Record<string, unknown> | null) ?? null;
    }
  }

  const warnings: string[] = [];
  if (!checks.ownerAuthConfigured) warnings.push("Owner login is not configured.");
  if (!checks.supabaseConfigured) warnings.push("Supabase is not configured. The app is running in sample-data mode.");
  if (!checks.metaConfigured) warnings.push("Meta app credentials are not fully configured.");
  if (!checks.tokenEncryptionConfigured) warnings.push("TOKEN_ENCRYPTION_KEY is not configured; tokens cannot be stored safely.");
  if (checks.forceTestMode) warnings.push("Force test mode is ON. No real Instagram messages will be sent.");

  return NextResponse.json({
    ok: true,
    checks,
    db,
    queueDepth,
    deadLetterCount,
    lastWebhookAt,
    lastSuccessfulSendAt,
    connectedAccount,
    warnings,
    serverTime: new Date().toISOString(),
  });
}
