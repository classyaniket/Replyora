import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { env, getAppUrl } from "@/lib/env";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { logEvent } from "@/lib/analytics/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, "base64");
}

function parseSignedRequest(signedRequest: string, appSecret: string): Record<string, unknown> | null {
  const [encodedSig, encodedPayload] = signedRequest.split(".", 2);
  if (!encodedSig || !encodedPayload) return null;

  const sig = base64UrlDecode(encodedSig);
  const payloadBuf = base64UrlDecode(encodedPayload);

  const expected = crypto.createHmac("sha256", appSecret).update(encodedPayload).digest();
  if (sig.length !== expected.length || !crypto.timingSafeEqual(sig, expected)) {
    return null;
  }

  try {
    const payload = JSON.parse(payloadBuf.toString("utf8")) as Record<string, unknown>;
    return payload;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  // Meta Data Deletion Callback
  // https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback
  // Expects: POST with signed_request form field
  // Returns: JSON { url, confirmation_code }

  const appSecret = env.server.metaAppSecret;
  if (!appSecret) {
    return NextResponse.json({ error: "Server not configured" }, { status: 503 });
  }

  let signedRequest: string | null = null;
  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const form = await req.formData();
    const val = form.get("signed_request");
    signedRequest = typeof val === "string" ? val : null;
  } else {
    // Try JSON or raw body
    try {
      const body = (await req.json()) as { signed_request?: string };
      signedRequest = body?.signed_request ?? null;
    } catch {
      signedRequest = null;
    }
  }

  if (!signedRequest) {
    return NextResponse.json({ error: "Missing signed_request" }, { status: 400 });
  }

  const payload = parseSignedRequest(signedRequest, appSecret);
  if (!payload) {
    return NextResponse.json({ error: "Invalid signed_request" }, { status: 400 });
  }

  const confirmationCode = crypto.randomBytes(16).toString("hex");
  const userId = typeof payload.user_id === "string" ? payload.user_id : String(payload.user_id ?? "unknown");

  // Best-effort: record request and delete tokens/account data for this user.
  if (isSupabaseConfigured()) {
    const db = getSupabaseAdmin();
    if (db) {
      try {
        // Find connected account by IG user id (best effort).
        const { data: account } = await db
          .from("connected_accounts")
          .select("id")
          .eq("ig_user_id", userId)
          .maybeSingle();

        if (account?.id) {
          await db.from("instagram_tokens").delete().eq("account_id", account.id);
          await db.from("connected_accounts").update({ status: "disconnected", updated_at: new Date().toISOString() }).eq("id", account.id);
        }

        await db.from("data_deletion_requests").insert({
          platform: "meta",
          platform_user_id: userId,
          confirmation_code: confirmationCode,
          status: "received",
          payload: { algorithm: payload.algorithm ?? null, issued_at: payload.issued_at ?? null },
        });
      } catch (e) {
        console.error("[replyora] data deletion callback DB error", e instanceof Error ? e.message : "unknown");
      }
    }
  }

  await logEvent({
    source: "system",
    eventType: "privacy.data_deletion_requested",
    status: "info",
    summary: "Meta data deletion callback received.",
    detail: `Confirmation code issued. Platform user ID recorded (masked).`,
    meta: { confirmationCode, platformUserIdMasked: userId.slice(0, 4) + "****" },
  }).catch(() => {});

  const statusUrl = `${getAppUrl()}/data-deletion/status?code=${encodeURIComponent(confirmationCode)}`;
  return NextResponse.json({ url: statusUrl, confirmation_code: confirmationCode });
}
