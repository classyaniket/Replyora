import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";

export type LogEventInput = {
  source: "instagram_webhook" | "system" | "owner_action" | "redirect";
  eventType: string;
  status: "ok" | "info" | "warning" | "error" | "skipped";
  summary: string;
  detail?: string | null;
  automationId?: string | null;
  automationName?: string | null;
  contactId?: string | null;
  contactLabel?: string | null;
  idempotencyKey?: string | null;
  meta?: Record<string, unknown>;
};

export async function logEvent(input: LogEventInput): Promise<void> {
  if (!isSupabaseConfigured()) {
    // No DB: nothing to persist. In production this should be configured.
    console.info("[replyora:event]", JSON.stringify({
      source: input.source,
      eventType: input.eventType,
      status: input.status,
      summary: input.summary,
      automationId: input.automationId ?? undefined,
      idempotencyKey: input.idempotencyKey ?? undefined,
    }));
    return;
  }
  const db = getSupabaseAdmin();
  if (!db) return;

  const row = {
    source: input.source,
    event_type: input.eventType,
    status: input.status,
    summary: input.summary,
    detail: input.detail ?? null,
    automation_id: input.automationId ?? null,
    automation_name: input.automationName ?? null,
    contact_id: input.contactId ?? null,
    contact_label: input.contactLabel ?? null,
    idempotency_key: input.idempotencyKey ?? null,
    meta: input.meta ?? {},
  };

  const { error } = await db.from("event_logs").insert(row);
  if (error) {
    // Never throw from logging; but surface to server console for diagnostics.
    console.error("[replyora:event_log_error]", error.message);
  }
}

export async function logEvents(inputs: LogEventInput[]): Promise<void> {
  for (const input of inputs) {
    await logEvent(input);
  }
}
