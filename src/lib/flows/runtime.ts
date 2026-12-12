import { z } from "zod";
import { requireSupabaseAdmin } from "@/lib/supabase/admin";
import { enqueueSend } from "@/lib/queue/queue";
import { logEvent } from "@/lib/analytics/log";
import { env } from "@/lib/env";
import { entryNode, gateMode, graphErrors, graphSchema, matchingConditions, nextNode, planStep } from "./graph";
import { windowEnd } from "./window";
import { messageText, readFlow } from "./store";
import type { Automation } from "@/types";

type Comment = {
  igUserId: string; commentId: string; commenterId?: string | null; mediaId?: string | null;
  text: string; timestamp?: string | null; live?: boolean;
};

/** Only a confirmed absence of a published graph allows the classic send path. */
export async function startPublishedFlow(rule: Automation, event: Comment, matchedKeyword: string | null, key: string) {
  try {
    const graph = (await readFlow(rule.id))?.published;
    if (!graph) return false;
    const expiresAt = windowEnd(event.timestamp, "comment");
    const [problem] = graphErrors(graph, gateMode(rule.followGateEnabled, rule.followGateMode));
    if (problem || !expiresAt || event.live || (!event.commenterId && graph.nodes.some((n) => n.data.kind === "button"))) {
      await logEvent({ source: "system", eventType: "flow.start_blocked", status: "warning", automationId: rule.id,
        summary: problem || "Flow requires an eligible comment, a valid timestamp and an identifiable sender for buttons." });
      return true;
    }
    const { error } = await requireSupabaseAdmin().from("flow_runs").insert({
      automation_id: rule.id, matched_revision: rule.updatedAt, idempotency_key: key, graph, cursor: entryNode(graph).id,
      ig_user_id: event.igUserId, comment_id: event.commentId, commenter_id: event.commenterId ?? null,
      condition_hits: matchingConditions(graph, { ...event, matchedKeyword }), expires_at: expiresAt,
    });
    if (error && error.code !== "23505") throw new Error("Could not start flow");
  } catch {
    await logEvent({ source: "system", eventType: "flow.start_failed", status: "error", automationId: rule.id,
      summary: "Flow could not start. Check the published graph, automation status and database." });
  }
  return true;
}

type Tap = {
  igUserId: string; senderId: string; recipientId: string; timestamp?: string | null; quickReplyPayload?: string | null;
};

export async function resumeButton(event: Tap, key: string) {
  const match = /^replyora:flow:([a-f0-9-]{36}):([a-zA-Z0-9_-]{1,80})$/.exec(event.quickReplyPayload ?? "");
  const expiresAt = windowEnd(event.timestamp, "interaction");
  if (!match || !z.string().uuid().safeParse(match[1]).success || !expiresAt || !event.senderId || event.recipientId !== event.igUserId) return false;
  const [, id, button] = match;
  const db = requireSupabaseAdmin();
  const { data: run } = await db.from("flow_runs").select("automation_id, graph")
    .eq("id", id).eq("state", "waiting").eq("cursor", button)
    .eq("ig_user_id", event.igUserId).eq("commenter_id", event.senderId).maybeSingle();
  if (!run) return false;
  const graph = graphSchema.parse(run.graph);
  if (!graph.nodes.some((n) => n.id === button && n.data.kind === "button")) return false;
  // CAS consumes the button once, even when two postbacks have different message IDs.
  const now = new Date().toISOString();
  const { data } = await db.from("flow_runs").update({
    state: "ready", cursor: nextNode(graph, button).id,
    recipient_id: event.senderId, expires_at: expiresAt, run_at: now,
  }).eq("id", id).eq("state", "waiting").eq("cursor", button).gt("run_at", now).select("id").maybeSingle();
  if (!data) return false;
  await logEvent({ source: "instagram_webhook", eventType: "dm.postback_received", status: "ok",
    automationId: run.automation_id, idempotencyKey: key, summary: "Flow quick reply received.", meta: { runId: id, nodeId: button } });
  return true;
}

type Run = {
  id: string; automation_id: string; graph: unknown; cursor: string; condition_hits: string[];
  ig_user_id: string; comment_id: string; recipient_id: string | null; expires_at: string; run_at: string;
};

async function move(run: Run, changes: Record<string, unknown>) {
  const { data, error } = await requireSupabaseAdmin().from("flow_runs").update(changes)
    .eq("id", run.id).eq("cursor", run.cursor).eq("state", "ready").select("id").maybeSingle();
  if (error) throw new Error("Flow state unavailable.");
  return Boolean(data);
}

async function advance(run: Run) {
  const graph = graphSchema.parse(run.graph);
  if (graphErrors(graph).length) throw new Error("Invalid flow snapshot.");
  const step = planStep(graph, run.cursor, run.condition_hits, !!run.recipient_id);
  if (step.type === "end") return move(run, { state: "completed", cursor: step.node.id });
  if (Date.parse(run.expires_at) <= Date.now()) return move(run, { state: "cancelled", reason: "Messaging window expired." });
  if (step.type === "delay") {
    // Anchor the delay to the preceding success/interaction, not the worker's arrival.
    const due = Date.parse(run.run_at) + step.minutes * 60_000;
    if (due >= Date.parse(run.expires_at)) return move(run, { state: "cancelled", reason: "Delay exceeds the messaging window." });
    const moved = await move(run, { state: "ready", cursor: step.next.id, run_at: new Date(due).toISOString() });
    if (moved && step.next.data.kind === "message" && step.next.data.channel === "follow_up") {
      await logEvent({ source: "system", status: "info", eventType: "follow_up.scheduled", summary: "Flow follow-up scheduled.",
        automationId: run.automation_id, meta: { runId: run.id, due } });
    }
    return moved;
  }
  const { node, kind, next, after } = step;
  const isAction = kind === "flow_action";
  const text = isAction ? null : messageText(node.data, run.automation_id);
  if (!isAction && (!text || text.length > 1000)) throw new Error("Invalid message.");
  if (!isAction && node.data.resourceId) {
    const { data } = await requireSupabaseAdmin().from("resource_links").select("id").eq("id", node.data.resourceId).maybeSingle();
    if (!data) throw new Error("Missing resource.");
  }
  const payload = {
    runId: run.id, automationId: run.automation_id, expiresAt: run.expires_at,
    flow: { cursor: run.cursor, node: node.id, next: next.id, after },
    ...(isAction ? { action: node.data.action } : {
      platform: "instagram", igUserId: run.ig_user_id, commentId: run.comment_id, recipientId: run.recipient_id,
      text, messageKind: kind,
      button: after === "waiting" ? {
        type: "quick_reply", label: next.data.buttonLabel, payload: `replyora:flow:${run.id}:${next.id}`,
      } : null,
    }),
  };
  const privateReply = kind === "private_reply" || kind === "opening_dm";
  const result = await enqueueSend({
    kind, flowRunId: run.id, automationId: run.automation_id, payload, maxAttempts: 3,
    payloadSummary: `Flow step: ${node.data.label}`,
    idempotencyKey: privateReply ? `send:private_reply:${run.ig_user_id}:${run.comment_id}:${run.automation_id}` : `flow:${run.id}:${node.id}`,
  });
  if (!result.ok) throw new Error("Queue unavailable.");
  return !result.deduped;
}

/** Called by the existing webhook drain and protected cron. No in-process timers. */
export async function prepareDueFlows(limit: number) {
  const db = requireSupabaseAdmin();
  const now = new Date().toISOString();
  const { error: expiryError } = await db.from("flow_runs").update({ state: "cancelled", reason: "Button wait expired." })
    .eq("state", "waiting").lte("run_at", now);
  if (expiryError) throw new Error("Flow storage unavailable.");
  const { data, error } = await db.from("flow_runs").select("*").eq("state", "ready").lte("run_at", now).order("run_at").limit(limit);
  if (error) throw new Error("Flow storage unavailable.");
  for (const run of data as Run[]) {
    try {
      if (env.server.forceTestMode) {
        await move(run, { state: "cancelled", reason: "Forced test mode." });
      } else {
        await advance(run);
      }
    } catch {
      // Never fall through to classic messaging on an invalid/custom graph.
      await move(run, { state: "failed", reason: "Check flow configuration, linked resources and queue." });
    }
  }
}
