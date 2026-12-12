import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import type { MessageKind } from "@/types";

export type EnqueueInput = {
  kind: MessageKind;
  runAt?: string; // ISO; default now
  automationId?: string | null;
  flowRunId?: string;
  contactId?: string | null;
  contactLabel?: string | null;
  payload: Record<string, unknown>;
  payloadSummary: string;
  idempotencyKey: string;
  maxAttempts?: number;
};

export type EnqueueResult =
  | { ok: true; id: string; deduped: false }
  | { ok: true; id: string; deduped: true }
  | { ok: false; error: string };

export async function enqueueSend(input: EnqueueInput): Promise<EnqueueResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase is not configured; cannot enqueue send." };
  }
  const db = getSupabaseAdmin();
  if (!db) return { ok: false, error: "Supabase admin client unavailable." };

  // Idempotency: if a queue row with the same idempotency_key exists, return it.
  const existing = await db
    .from("send_queue")
    .select("id")
    .eq("idempotency_key", input.idempotencyKey)
    .maybeSingle();

  if (existing.data?.id) {
    return { ok: true, id: String(existing.data.id), deduped: true };
  }

  const row = {
    kind: input.kind,
    run_at: input.runAt ?? new Date().toISOString(),
    automation_id: input.automationId ?? null,
    ...(input.flowRunId ? { flow_run_id: input.flowRunId } : {}),
    contact_id: input.contactId ?? null,
    contact_label: input.contactLabel ?? null,
    payload: input.payload,
    payload_summary: input.payloadSummary,
    idempotency_key: input.idempotencyKey,
    status: "queued",
    attempts: 0,
    max_attempts: input.maxAttempts ?? 5,
  };

  const { data, error } = await db.from("send_queue").insert(row).select("id").single();
  if (error) {
    // Unique violation race: treat as deduped.
    if (error.code === "23505") {
      const again = await db.from("send_queue").select("id").eq("idempotency_key", input.idempotencyKey).maybeSingle();
      if (again.data?.id) return { ok: true, id: String(again.data.id), deduped: true };
    }
    return { ok: false, error: error.message };
  }
  return { ok: true, id: String(data.id), deduped: false };
}

export function computeBackoffMs(attempt: number): number {
  // attempt is 1-based after first failure. 1->30s, 2->2m, 3->5m, 4->15m, 5->30m
  const table = [30_000, 120_000, 300_000, 900_000, 1_800_000];
  return table[Math.min(Math.max(attempt - 1, 0), table.length - 1)];
}

export function isRetryableErrorCategory(category: string): boolean {
  // Permanent: auth/permission/policy/invalid_recipient/bad_request.
  // Retryable: rate_limit/transient/network/unknown_temporary.
  return ["rate_limit", "transient", "network", "timeout", "server_error"].includes(category);
}

export function classifyMetaError(err: unknown): { category: string; retryable: boolean; message: string } {
  const anyErr = err as { status?: number; code?: number; message?: string; name?: string } | null;
  const status = anyErr?.status ?? 0;
  const code = anyErr?.code;
  const message = anyErr?.message ?? "Unknown error";

  // Meta rate limit codes vary; 4 / 17 / 32 / 613 are common. Also HTTP 429.
  if (status === 429 || code === 4 || code === 17 || code === 32 || code === 613) {
    return { category: "rate_limit", retryable: true, message };
  }
  // Auth/token issues
  if (status === 401 || code === 190) {
    return { category: "auth", retryable: false, message };
  }
  // Permissions/policy
  if (status === 403 || code === 10 || code === 200 || code === 230) {
    return { category: "permission", retryable: false, message };
  }
  // Bad request / invalid params / unsupported
  if (status === 400 || code === 100) {
    return { category: "bad_request", retryable: false, message };
  }
  // Server/transient
  if (status >= 500 || code === 1 || code === 2) {
    return { category: "server_error", retryable: true, message };
  }
  if (anyErr?.name === "MetaGraphError" && status === 408) {
    return { category: "timeout", retryable: true, message };
  }
  return { category: "unknown", retryable: false, message };
}
