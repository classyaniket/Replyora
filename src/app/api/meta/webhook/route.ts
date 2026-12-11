import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { verifyMetaSignature } from "@/lib/meta/signature";
import { processWebhookPayload } from "@/lib/automations/engine";
import { processQueueBatch } from "@/lib/queue/processor";
import { logEvent } from "@/lib/analytics/log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/meta/webhook
 * Meta webhook verification handshake.
 * Meta sends: hub.mode=subscribe, hub.verify_token=<your token>, hub.challenge=<random string>
 * We must return the challenge (plain text) with 200 if the token matches.
 */
export async function GET(req: NextRequest) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");

  const expected = env.server.metaWebhookVerifyToken;
  if (!expected) {
    return new NextResponse("Webhook verify token is not configured on the server.", { status: 503 });
  }

  if (mode === "subscribe" && token && challenge && token === expected) {
    // Return the challenge exactly as provided.
    return new NextResponse(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return new NextResponse("Forbidden", { status: 403 });
}

/**
 * POST /api/meta/webhook
 * Receives webhook events from Meta.
 * - Verifies X-Hub-Signature-256.
 * - Parses and processes events.
 * - Returns 200 quickly (Meta retries on non-2xx).
 */
export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-hub-signature-256");

  // Verify signature. If no app secret is configured, reject.
  if (!env.server.metaAppSecret) {
    return NextResponse.json({ ok: false, error: "META_APP_SECRET not configured." }, { status: 503 });
  }

  const valid = verifyMetaSignature(rawBody, signature);
  if (!valid) {
    // Do not leak details. Log a safe warning.
    console.warn("[replyora] webhook signature verification failed");
    return new NextResponse("Invalid signature", { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new NextResponse("Invalid JSON", { status: 400 });
  }

  // Basic shape check.
  if (!payload || typeof payload !== "object") {
    return new NextResponse("Invalid payload", { status: 400 });
  }

  // Process asynchronously-ish but within the request (Vercel serverless limits apply).
  // For reliability on Vercel, we do the work here but keep it bounded.
  try {
    const result = await processWebhookPayload(payload);
    // After ingesting events, attempt to drain a small batch of the queue.
    // This keeps the system working on free tiers without a dedicated worker.
    // For higher volume, use a cron/job to call /api/queue/process.
    try {
      await processQueueBatch(5);
    } catch (e) {
      console.error("[replyora] post-webhook queue drain failed", e instanceof Error ? e.message : "unknown");
    }

    // Always return 200 to Meta once signature is verified and payload parsed.
    return NextResponse.json({ ok: true, ...(result.ok ? { received: result.received, handled: result.handled, deduped: result.deduped } : {}) });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Webhook processing failed";
    console.error("[replyora] webhook processing error", message);
    // Still return 200 to avoid retry storms for our own bugs; the error is logged.
    await logEvent({
      source: "system",
      eventType: "webhook.processing_error",
      status: "error",
      summary: "Webhook processing error.",
      detail: message.slice(0, 500),
    }).catch(() => {});
    return NextResponse.json({ ok: true, error: "processing_error" });
  }
}
