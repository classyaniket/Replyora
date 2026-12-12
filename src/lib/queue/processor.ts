import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { logEvent } from "@/lib/analytics/log";
import { computeBackoffMs, isRetryableErrorCategory } from "@/lib/queue/queue";
import { sendQueuePayload } from "@/lib/automations/engine";

export type ProcessQueueResult = {
  ok: true;
  processed: number;
  sent: number;
  failed: number;
  retried: number;
  skipped: number;
};

export async function processQueueBatch(limit = 10): Promise<ProcessQueueResult | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured." };
  }
  const db = getSupabaseAdmin();
  if (!db) return { ok: false, error: "Supabase admin client unavailable." };

  const nowIso = new Date().toISOString();
  const { data: rows, error } = await db
    .from("send_queue")
    .select("id, kind, payload, attempts, max_attempts, idempotency_key, automation_id, contact_label, payload_summary, status")
    .in("status", ["queued", "retry"])
    .lte("run_at", nowIso)
    .order("run_at", { ascending: true })
    .limit(limit);

  if (error) return { ok: false, error: error.message };

  let processed = 0;
  let sent = 0;
  let failed = 0;
  let retried = 0;
  let skipped = 0;

  for (const row of rows ?? []) {
    const id = String(row.id);
    // Claim the row (optimistic lock).
    const { data: claimed, error: claimErr } = await db
      .from("send_queue")
      .update({ status: "processing", updated_at: new Date().toISOString() })
      .eq("id", id)
      .in("status", ["queued", "retry"])
      .select("id")
      .maybeSingle();
    if (claimErr || !claimed) {
      skipped++;
      continue;
    }

    processed++;
    const payload = (row.payload ?? {}) as Record<string, unknown>;
    const attempts = Number(row.attempts ?? 0);
    const maxAttempts = Number(row.max_attempts ?? 5);

    const result = await sendQueuePayload({
      id,
      kind: String(row.kind ?? ""),
      payload,
      attempts,
    });

    if (result.ok) {
      await db
        .from("send_queue")
        .update({
          status: "sent",
          attempts: attempts + 1,
          sent_at: new Date().toISOString(),
          last_error: null,
          last_error_category: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);

      await logEvent({
        source: "system",
        eventType: `dm.${String(row.kind)}_sent`,
        status: "ok",
        summary: `Message sent (${String(row.kind)}).`,
        detail: String(row.payload_summary ?? ""),
        automationId: (row.automation_id as string | null) ?? null,
        contactLabel: (row.contact_label as string | null) ?? null,
        idempotencyKey: (row.idempotency_key as string | null) ?? null,
        meta: { queueId: id },
      });
      sent++;
      continue;
    }

    const nextAttempt = attempts + 1;
    const retryable = result.retryable && isRetryableErrorCategory(result.category) && nextAttempt < maxAttempts;
    if (retryable) {
      const backoffMs = computeBackoffMs(nextAttempt);
      const nextRunAt = new Date(Date.now() + backoffMs).toISOString();
      await db
        .from("send_queue")
        .update({
          status: "retry",
          attempts: nextAttempt,
          run_at: nextRunAt,
          last_error: result.error.slice(0, 1000),
          last_error_category: result.category,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);

      await logEvent({
        source: "system",
        eventType: "queue.retry_scheduled",
        status: "warning",
        summary: `Send failed; retry scheduled (${result.category}).`,
        detail: result.error.slice(0, 500),
        automationId: (row.automation_id as string | null) ?? null,
        contactLabel: (row.contact_label as string | null) ?? null,
        idempotencyKey: (row.idempotency_key as string | null) ?? null,
        meta: { queueId: id, nextRunAt, attempt: nextAttempt, category: result.category },
      });
      retried++;
    } else {
      const terminalStatus = result.category === "rate_limit" ? "failed" : "dead_letter";
      await db
        .from("send_queue")
        .update({
          status: terminalStatus,
          attempts: nextAttempt,
          last_error: result.error.slice(0, 1000),
          last_error_category: result.category,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);

      await logEvent({
        source: "system",
        eventType: `dm.${String(row.kind)}_failed`,
        status: "error",
        summary: `Message failed (${result.category}).`,
        detail: result.error.slice(0, 500),
        automationId: (row.automation_id as string | null) ?? null,
        contactLabel: (row.contact_label as string | null) ?? null,
        idempotencyKey: (row.idempotency_key as string | null) ?? null,
        meta: { queueId: id, terminalStatus, category: result.category },
      });
      failed++;
    }
  }

  return { ok: true, processed, sent, failed, retried, skipped };
}
