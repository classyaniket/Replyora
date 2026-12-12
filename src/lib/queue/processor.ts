import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { env, isSupabaseConfigured } from "@/lib/env";
import { logEvent } from "@/lib/analytics/log";
import { computeBackoffMs, isRetryableErrorCategory } from "@/lib/queue/queue";
import { prepareDueFlows } from "@/lib/flows/runtime";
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

  // Do not automatically resend after an interrupted in-flight request: the
  // remote service may already have accepted it. Surface for owner review.
  const stale = await db.from("send_queue").update({
    status: "dead_letter", last_error_category: "unknown_outcome", last_error: "Worker interrupted; verify remote outcome before retrying.",
  }).eq("status", "processing").lt("updated_at", new Date(Date.now() - 10 * 60_000).toISOString());
  if (stale.error) return { ok: false, error: "Queue unavailable." };

  const total: ProcessQueueResult = { ok: true, processed: 0, sent: 0, failed: 0, retried: 0, skipped: 0 };
  // Allow short chains to progress during this drain without exceeding the
  // request's job budget. Longer chains and delays continue in the next drain.
  for (let round = 0; round < 3 && total.processed < limit; round++) {
    const remaining = limit - total.processed;
    try {
      await prepareDueFlows(remaining);
    } catch {
      return { ok: false, error: "Flow storage unavailable. Check migrations." };
    }
    const batch = await processJobs(remaining);
    if (!batch.ok) return batch;
    for (const key of ["processed", "sent", "failed", "retried", "skipped"] as const) total[key] += batch[key];
    if (!batch.continueFlows) break;
  }
  return total;
}

async function processJobs(limit: number): Promise<(ProcessQueueResult & { continueFlows: boolean }) | { ok: false; error: string }> {
  const db = getSupabaseAdmin()!;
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

  let continueFlows = false;
  const cap = Number.isSafeInteger(env.server.maxSendsPerMinute) && env.server.maxSendsPerMinute > 0 ? env.server.maxSendsPerMinute : 20;
  for (const row of rows ?? []) {
    const id = String(row.id);
    const claim = await db.rpc("claim_reply_job", { p_id: id, p_per_minute: cap });
    if (claim.error) return { ok: false, error: "Could not claim queue job." };
    if (claim.data !== "claimed") {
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

    const action = row.kind === "flow_action";
    if (result.ok) {
      const saved = await db
        .from("send_queue")
        .update({
          status: "sent",
          attempts: attempts + 1,
          sent_at: new Date().toISOString(),
          last_error: null,
          last_error_category: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id).eq("status", "processing").select("id").maybeSingle();
      if (!saved.data) return { ok: false, error: "Could not record the job outcome." };

      await logEvent({
        source: "system",
        eventType: action ? "flow.action_sent" : `dm.${String(row.kind)}_sent`,
        status: "ok",
        summary: action ? "HTTPS action accepted." : `Message sent (${String(row.kind)}).`,
        detail: String(row.payload_summary ?? ""),
        automationId: (row.automation_id as string | null) ?? null,
        contactLabel: (row.contact_label as string | null) ?? null,
        idempotencyKey: (row.idempotency_key as string | null) ?? null,
        meta: { queueId: id },
      });
      if ((payload.flow as { after?: string } | undefined)?.after === "ready") continueFlows = true;
      sent++;
      continue;
    }

    if (result.category === "test_mode" || result.category === "window_expired") {
      const { error } = await db.from("send_queue").update({ status: "skipped", last_error_category: result.category })
        .eq("id", id).eq("status", "processing");
      if (error) return { ok: false, error: "Could not record skipped job." };
      await logEvent({ source: "system", eventType: result.category === "test_mode" ? "send.test_blocked" : "queue.cancelled",
        status: "skipped", summary: result.error, automationId: row.automation_id, meta: { queueId: id } });
      skipped++;
      continue;
    }
    const nextAttempt = attempts + 1;
    const retryable = result.retryable && isRetryableErrorCategory(result.category) && nextAttempt < maxAttempts;
    if (retryable) {
      const backoffMs = computeBackoffMs(nextAttempt);
      const nextRunAt = new Date(Date.now() + backoffMs).toISOString();
      const saved = await db
        .from("send_queue")
        .update({
          status: "retry",
          attempts: nextAttempt,
          run_at: nextRunAt,
          last_error: result.error.slice(0, 1000),
          last_error_category: result.category,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id).eq("status", "processing").select("id").maybeSingle();
      if (!saved.data) return { ok: false, error: "Could not record the job outcome." };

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
      const saved = await db
        .from("send_queue")
        .update({
          status: terminalStatus,
          attempts: nextAttempt,
          last_error: result.error.slice(0, 1000),
          last_error_category: result.category,
          updated_at: new Date().toISOString(),
        })
        .eq("id", id).eq("status", "processing").select("id").maybeSingle();
      if (!saved.data) return { ok: false, error: "Could not record the job outcome." };

      await logEvent({
        source: "system",
        eventType: action ? "flow.action_failed" : `dm.${String(row.kind)}_failed`,
        status: "error",
        summary: action ? "HTTPS action failed." : `Message failed (${result.category}).`,
        detail: result.error.slice(0, 500),
        automationId: (row.automation_id as string | null) ?? null,
        contactLabel: (row.contact_label as string | null) ?? null,
        idempotencyKey: (row.idempotency_key as string | null) ?? null,
        meta: { queueId: id, terminalStatus, category: result.category },
      });
      failed++;
    }
  }

  return { ok: true, processed, sent, failed, retried, skipped, continueFlows };
}
