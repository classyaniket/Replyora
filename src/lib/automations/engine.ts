import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSupabaseConfigured, env } from "@/lib/env";
import { deliveryUrl } from "@/lib/analytics/links";
import { logEvent } from "@/lib/analytics/log";
import { enqueueSend } from "@/lib/queue/queue";
import { matchAutomation, pickVariant, validateDriveOrHttpsUrl } from "@/lib/automations/matcher";
import { startPublishedFlow, resumeButton } from "@/lib/flows/runtime";
import { windowEnd } from "@/lib/flows/window";
import { sendAction } from "@/lib/flows/actions";
import { graphRequest } from "@/lib/meta/graph";
import type { Automation } from "@/types";

type NormalizedCommentEvent = {
  type: "comment";
  igUserId: string; // the professional account (recipient side owner)
  commentId: string;
  mediaId?: string | null;
  mediaProductType?: string | null;
  isReply?: boolean;
  live?: boolean;
  text: string;
  commenterId?: string | null;
  commenterUsername?: string | null;
  timestamp?: string | null;
  raw: Record<string, unknown>;
};

type NormalizedMessageEvent = {
  type: "message";
  igUserId: string;
  senderId: string;
  recipientId: string;
  mid?: string | null;
  timestamp?: string | null;
  text?: string | null;
  quickReplyPayload?: string | null;
  isEcho?: boolean;
  raw: Record<string, unknown>;
};

type NormalizedEvent = NormalizedCommentEvent | NormalizedMessageEvent | { type: "unknown"; igUserId?: string | null; raw: Record<string, unknown> };

function asObj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
function asStr(v: unknown): string | null {
  return typeof v === "string" ? v : typeof v === "number" ? String(v) : null;
}

export function normalizeWebhookPayload(payload: unknown): NormalizedEvent[] {
  const root = asObj(payload);
  const entries = Array.isArray(root.entry) ? root.entry : [];
  const out: NormalizedEvent[] = [];

  for (const entryRaw of entries) {
    const entry = asObj(entryRaw);
    const igUserId = asStr(entry.id) ?? "";

    // Messaging events (DMs / postbacks / quick replies)
    const messaging = Array.isArray(entry.messaging) ? entry.messaging : [];
    for (const mRaw of messaging) {
      const m = asObj(mRaw);
      const sender = asObj(m.sender);
      const recipient = asObj(m.recipient);
      const message = asObj(m.message);
      const postback = asObj(m.postback);
      const quickReply = asObj(message.quick_reply);
      const isEcho = message.is_echo === true;

      const quickReplyPayload = asStr(quickReply.payload) ?? asStr(postback.payload);
      const text = asStr(message.text) ?? asStr(postback.title) ?? null;
      const mid = asStr(message.mid) ?? asStr(postback.mid) ?? null;
      const senderId = asStr(sender.id) ?? "";
      const recipientId = asStr(recipient.id) ?? igUserId;
      if (senderId || recipientId || text || quickReplyPayload) {
        out.push({
          type: "message",
          igUserId: igUserId || recipientId,
          senderId,
          recipientId,
          mid,
          timestamp: asStr(m.timestamp),
          text,
          quickReplyPayload,
          isEcho,
          raw: m,
        });
      }
    }

    // Changes (comments, mentions, etc.)
    const changes = Array.isArray(entry.changes) ? entry.changes : [];
    for (const cRaw of changes) {
      const c = asObj(cRaw);
      const field = asStr(c.field);
      const value = asObj(c.value);

      if (field === "comments") {
        // Ignore delete/remove events.
        const verb = asStr(value.verb);
        if (verb && verb.toLowerCase() === "remove") {
          continue;
        }
        // Instagram comment webhook shape (common):
        // value: { id: <comment_id>, text: "...", media: { id: ... }, from: { id, username } }
        const commentId = asStr(value.id) ?? asStr(value.comment_id);
        const text = asStr(value.text) ?? "";
        const media = asObj(value.media);
        const from = asObj(value.from);
        if (commentId) {
          out.push({
            type: "comment",
            igUserId,
            commentId,
            mediaId: asStr(media.id) ?? asStr(value.media_id),
            mediaProductType: asStr(media.media_product_type),
            isReply: Boolean(value.parent_id ?? value.parent_comment_id),
            text,
            commenterId: asStr(from.id),
            commenterUsername: asStr(from.username),
            timestamp: asStr(value.timestamp) ?? asStr(entry.time),
            raw: c,
          });
          continue;
        }
      }

      // Some integrations deliver comment-like events under other fields.
      if (field === "live_comments" || field === "feed_comments") {
        const commentId = asStr(value.comment_id) ?? asStr(value.id);
        if (commentId) {
          out.push({
            type: "comment",
            igUserId,
            commentId,
            live: field === "live_comments",
            mediaId: asStr(value.media_id),
            text: asStr(value.text) ?? asStr(value.message) ?? "",
            commenterId: asStr(asObj(value.from).id) ?? asStr(value.from),
            commenterUsername: null,
            timestamp: asStr(entry.time),
            raw: c,
          });
          continue;
        }
      }

      out.push({ type: "unknown", igUserId, raw: c });
    }
  }

  // Fallback: sometimes payload is a single object for tests.
  if (out.length === 0 && root.object) {
    out.push({ type: "unknown", igUserId: null, raw: root });
  }

  return out;
}

function commentIdempotencyKey(igUserId: string, commentId: string): string {
  return `ig:comment:${igUserId}:${commentId}`;
}
function messageIdempotencyKey(igUserId: string, mid: string): string {
  return `ig:message:${igUserId}:${mid}`;
}

async function markProcessedEvent(params: {
  idempotencyKey: string;
  eventType: string;
  igUserId?: string | null;
  payload: Record<string, unknown>;
}): Promise<boolean> {
  if (!isSupabaseConfigured()) return true;
  const db = getSupabaseAdmin();
  if (!db) return true;
  const { error } = await db.from("processed_webhook_events").insert({
    idempotency_key: params.idempotencyKey,
    event_type: params.eventType,
    ig_user_id: params.igUserId ?? null,
    payload: params.payload,
    status: "received",
  });
  if (error) {
    // Unique violation => already processed.
    if (error.code === "23505") return false;
    throw new Error("Webhook receipt could not be persisted.");
  }
  return true;
}

async function getActiveAutomationsForAccount(igUserId: string): Promise<Automation[]> {
  if (!isSupabaseConfigured()) return [];
  const db = getSupabaseAdmin();
  if (!db) return [];
  const { data: connected } = await db.from("connected_accounts").select("id")
    .eq("ig_user_id", igUserId).eq("status", "connected").maybeSingle();
  if (!connected) return [];
  const { data, error } = await db
    .from("automations")
    .select("*")
    .eq("status", "active").order("created_at").order("id");
  if (error || !data) return [];
  // Map minimal fields we need; reuse the same shape as data.ts would produce.
  // For engine use we only need matching/flow fields.
  return (data as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    name: String(r.name ?? "Automation"),
    status: r.status as Automation["status"],
    triggerScope: (r.trigger_scope as Automation["triggerScope"]) ?? "specific_post",
    postId: (r.post_id as string | null) ?? null,
    postLabel: (r.post_label as string | null) ?? null,
    matchMode: (r.match_mode as Automation["matchMode"]) ?? "keywords",
    keywords: Array.isArray(r.keywords) ? (r.keywords as string[]) : [],
    keywordMatchType: (r.keyword_match_type as Automation["keywordMatchType"]) ?? "contains",
    caseInsensitive: r.case_insensitive !== false,
    excludeKeywords: Array.isArray(r.exclude_keywords) ? (r.exclude_keywords as string[]) : [],
    ignoreCommentReplies: r.ignore_comment_replies !== false,
    publicReplyEnabled: r.public_reply_enabled === true,
    publicReplyVariants: Array.isArray(r.public_reply_variants) ? (r.public_reply_variants as string[]) : [],
    openingDmEnabled: r.opening_dm_enabled !== false,
    openingDmTextVariants: Array.isArray(r.opening_dm_text_variants) ? (r.opening_dm_text_variants as string[]) : [],
    openingButtonLabel: String(r.opening_button_label ?? "Send me the link"),
    openingButtonType: (r.opening_button_type as Automation["openingButtonType"]) ?? "quick_reply",
    openingButtonUrl: (r.opening_button_url as string | null) ?? null,
    mainDmEnabled: r.main_dm_enabled !== false,
    mainDmText: String(r.main_dm_text ?? ""),
    mainDmLinkUrl: (r.main_dm_link_url as string | null) ?? null,
    mainDmLinkTitle: (r.main_dm_link_title as string | null) ?? null,
    followGateEnabled: r.follow_gate_enabled === true,
    followGateMode: (r.follow_gate_mode as Automation["followGateMode"]) ?? "unavailable",
    followUpEnabled: r.follow_up_enabled === true,
    followUpDelayMinutes: Number(r.follow_up_delay_minutes ?? 60),
    followUpText: (r.follow_up_text as string | null) ?? null,
    safetyHourlyCap: Number(r.safety_hourly_cap ?? 50),
    createdAt: String(r.created_at ?? new Date().toISOString()),
    updatedAt: String(r.updated_at ?? new Date().toISOString()),
    lastTriggeredAt: (r.last_triggered_at as string | null) ?? null,
    stats: { triggered: 0, keywordMatches: 0, dmsSent: 0, dmsFailed: 0, buttonTaps: 0, linkClicks: 0 },
  }));
}

async function getConnectedAccountToken(igUserId: string): Promise<{ accessToken: string; accountRowId: string } | null> {
  if (!isSupabaseConfigured()) return null;
  const db = getSupabaseAdmin();
  if (!db) return null;
  const { data: account } = await db
    .from("connected_accounts")
    .select("id, ig_user_id, status")
    .eq("ig_user_id", igUserId)
    .maybeSingle();
  if (!account?.id || account.status !== "connected") return null;

  const { data: tokenRow } = await db
    .from("instagram_tokens")
    .select("access_token_encrypted")
    .eq("account_id", account.id)
    .maybeSingle();
  if (!tokenRow?.access_token_encrypted) return null;

  try {
    const { decryptToken } = await import("@/lib/crypto/token-encryption");
    const accessToken = decryptToken(String(tokenRow.access_token_encrypted));
    return { accessToken, accountRowId: String(account.id) };
  } catch (e) {
    console.error("[replyora] token decrypt failed", e instanceof Error ? e.message : "unknown");
    return null;
  }
}

function automationMatchesScope(automation: Automation, mediaId: string | null | undefined): boolean {
  if (automation.triggerScope === "all_posts") return true;
  if (automation.triggerScope === "next_post") {
    // "Next post" is a configuration mode: treat as active for any post until the
    // first matched trigger is consumed (consumption handled elsewhere). For safety,
    // only match when a post id is present.
    return Boolean(mediaId);
  }
  // specific_post
  if (!automation.postId) return false;
  if (!mediaId) return false;
  return automation.postId === mediaId;
}

function renderMainDmText(automation: Automation): string {
  let text = automation.mainDmText || "";
  const link = automation.mainDmLinkUrl?.trim() || "";
  text = text.replaceAll("{resource_link}", link);
  text = text.replaceAll("{link}", link);
  // Basic cleanup: collapse excessive blank lines.
  text = text.replace(/\n{3,}/g, "\n\n").trim();
  // If link wasn't in the text but is configured, append it.
  if (link && !text.includes(link)) {
    text = text ? `${text}\n\n${link}` : link;
  }
  return text;
}

export async function processWebhookPayload(payload: unknown): Promise<{ ok: true; received: number; handled: number; deduped: number } | { ok: false; error: string }> {
  const events = normalizeWebhookPayload(payload);
  let handled = 0;
  let deduped = 0;

  for (const event of events) {
    if (event.type === "comment") {
      const result = await handleCommentEvent(event);
      if (result === "handled") handled++;
      if (result === "deduped") deduped++;
    } else if (event.type === "message") {
      const result = await handleMessageEvent(event);
      if (result === "handled") handled++;
      if (result === "deduped") deduped++;
    } else {
      await logEvent({
        source: "instagram_webhook",
        eventType: "webhook.unknown_event",
        status: "info",
        summary: "Received a webhook event that Replyora does not handle yet.",
        detail: "The event was stored for inspection. No action was taken.",
        meta: { raw: event.raw },
      });
    }
  }

  return { ok: true, received: events.length, handled, deduped };
}

async function handleCommentEvent(event: NormalizedCommentEvent): Promise<"handled" | "deduped" | "skipped"> {
  const key = commentIdempotencyKey(event.igUserId, event.commentId);
  const claimed = await markProcessedEvent({
    idempotencyKey: key,
    eventType: "comment",
    igUserId: event.igUserId,
    payload: event.raw,
  });
  if (!claimed) {
    await logEvent({
      source: "system",
      eventType: "queue.duplicate_ignored",
      status: "skipped",
      summary: "Duplicate comment webhook event ignored.",
      detail: `Comment ${event.commentId} was already processed.`,
      idempotencyKey: key,
      meta: { commentId: event.commentId, igUserId: event.igUserId },
    });
    return "deduped";
  }

  // Log the received comment (without storing unnecessary personal data).
  await logEvent({
    source: "instagram_webhook",
    eventType: "comment.received",
    status: "info",
    summary: `Comment received${event.commenterUsername ? ` from @${event.commenterUsername}` : ""}.`,
    detail: event.mediaId ? `Media: ${event.mediaId}` : null,
    idempotencyKey: key,
    contactLabel: event.commenterUsername ? `@${event.commenterUsername}` : event.commenterId ?? null,
    meta: { commentId: event.commentId, mediaId: event.mediaId ?? null },
  });

  if (!isSupabaseConfigured()) {
    await logEvent({
      source: "system",
      eventType: "automation.skipped_no_db",
      status: "warning",
      summary: "Comment received but Supabase is not configured, so no automation could run.",
      detail: "Configure Supabase and create automations to process events.",
      idempotencyKey: key,
    });
    return "skipped";
  }

  if (event.commenterId === event.igUserId) return "skipped";
  const automations = await getActiveAutomationsForAccount(event.igUserId);
  if (automations.length === 0) return "handled";

  for (const automation of automations) {
    if (!automationMatchesScope(automation, event.mediaId)) continue;
    const match = matchAutomation(automation, { text: event.text, isReplyToComment: event.isReply });
    if (!match.matched) continue;

    await logEvent({
      source: "instagram_webhook",
      eventType: "comment.keyword_matched",
      status: "ok",
      summary: `${match.reason}`,
      detail: `Automation: ${automation.name}`,
      automationId: automation.id,
      automationName: automation.name,
      contactLabel: event.commenterUsername ? `@${event.commenterUsername}` : event.commenterId ?? null,
      idempotencyKey: key,
      meta: { commentId: event.commentId, mediaId: event.mediaId, matchedKeyword: match.matchedKeyword ?? null },
    });

    // A published graph owns this match, never both graph and classic send paths.
    if (await startPublishedFlow(automation, event, match.matchedKeyword ?? null, key)) break;

    const expiresAt = windowEnd(event.timestamp, "comment");
    if (!expiresAt || event.live) {
      await logEvent({ source: "system", status: "skipped", eventType: "automation.window_blocked", automationId: automation.id,
        summary: "No verifiable private reply window for this comment." });
      break;
    }

    // Enqueue the private reply (opening DM / first private reply).
    // Meta rule: one private reply per comment. We enforce via idempotency key.
    const privateReplyKey = `send:private_reply:${event.igUserId}:${event.commentId}:${automation.id}`;
    const openingText = pickVariant(automation.openingDmTextVariants, privateReplyKey) ?? automation.mainDmText ?? "Thanks for your comment!";
    const mainText = renderMainDmText({ ...automation, mainDmLinkUrl: await deliveryUrl(automation.mainDmLinkUrl, automation.id) });

    // Validate link if present.
    if (automation.mainDmLinkUrl) {
      const linkCheck = validateDriveOrHttpsUrl(automation.mainDmLinkUrl);
      if (!linkCheck.ok) {
        await logEvent({
          source: "system",
          eventType: "automation.config_error",
          status: "error",
          summary: "Automation link URL is invalid; message not sent.",
          detail: linkCheck.reason,
          automationId: automation.id,
          automationName: automation.name,
          idempotencyKey: privateReplyKey,
        });
        continue;
      }
    }

    // If opening DM is enabled, the private reply is the opening DM.
    // The button payload carries context for the follow-up send.
    const useOpening = automation.openingDmEnabled && automation.openingDmTextVariants.length > 0;
    const payload: Record<string, unknown> = {
      platform: "instagram",
      igUserId: event.igUserId,
      commentId: event.commentId,
      commenterId: event.commenterId ?? null,
      commenterUsername: event.commenterUsername ?? null,
      automationId: automation.id,
      automationName: automation.name,
      expiresAt,
      messageKind: useOpening ? "opening_dm" : "private_reply",
      text: useOpening ? openingText : mainText,
      button: useOpening
        ? {
            label: automation.openingButtonLabel || "Get it",
            type: automation.openingButtonType,
            url: await deliveryUrl(automation.openingButtonUrl, automation.id) ?? null,
            // Payload used to correlate postback -> automation/main message.
            payload: `replyora:auto:${automation.id}:comment:${event.commentId}`,
          }
        : null,
      // Store the follow-up main DM to send after postback (if opening is used).
      mainDm: useOpening && automation.mainDmEnabled
        ? {
            text: mainText,
            linkUrl: automation.mainDmLinkUrl ?? null,
            linkTitle: automation.mainDmLinkTitle ?? null,
          }
        : null,
      followGate: {
        enabled: automation.followGateEnabled,
        mode: automation.followGateMode,
      },
    };

    const enqueueResult = await enqueueSend({
      kind: useOpening ? "opening_dm" : "private_reply",
      automationId: automation.id,
      contactLabel: event.commenterUsername ? `@${event.commenterUsername}` : event.commenterId ?? null,
      payload,
      payloadSummary: useOpening
        ? `Opening DM (private reply) for comment ${event.commentId}`
        : `Private reply for comment ${event.commentId}`,
      idempotencyKey: privateReplyKey,
      maxAttempts: 3,
    });

    if (enqueueResult.ok) {
      await logEvent({
        source: "system",
        eventType: enqueueResult.deduped ? "queue.deduped" : "queue.enqueued",
        status: "ok",
        summary: enqueueResult.deduped
          ? "Private reply was already queued (deduped)."
          : "Private reply queued for sending.",
        detail: `Automation: ${automation.name}. ${useOpening ? "Opening DM with button." : "Direct private reply."}`,
        automationId: automation.id,
        automationName: automation.name,
        contactLabel: event.commenterUsername ? `@${event.commenterUsername}` : event.commenterId ?? null,
        idempotencyKey: privateReplyKey,
      });
    } else {
      await logEvent({
        source: "system",
        eventType: "queue.enqueue_failed",
        status: "error",
        summary: "Failed to queue private reply.",
        detail: enqueueResult.error,
        automationId: automation.id,
        automationName: automation.name,
        idempotencyKey: privateReplyKey,
      });
    }

    // Optional public comment reply (best-effort; only when API supports it and is configured).
    if (automation.publicReplyEnabled && automation.publicReplyVariants.length > 0) {
      const publicText = pickVariant(automation.publicReplyVariants, `public:${privateReplyKey}`);
      if (publicText) {
        const publicKey = `send:public_reply:${event.igUserId}:${event.commentId}:${automation.id}`;
        await enqueueSend({
          kind: "public_comment_reply",
          automationId: automation.id,
          contactLabel: event.commenterUsername ? `@${event.commenterUsername}` : event.commenterId ?? null,
          payload: {
            platform: "instagram",
            igUserId: event.igUserId,
            commentId: event.commentId,
            automationId: automation.id,
            expiresAt,
            messageKind: "public_comment_reply",
            text: publicText,
          },
          payloadSummary: `Public comment reply for comment ${event.commentId}`,
          idempotencyKey: publicKey,
          maxAttempts: 2,
        });
      }
    }

    // For "next_post" scope, disable after first trigger to avoid unintended repeats.
    if (automation.triggerScope === "next_post") {
      await disableNextPostAutomation(automation.id);
    }

    // Only trigger the first matching automation per comment to avoid spam.
    break;
  }

  return "handled";
}

async function disableNextPostAutomation(automationId: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const db = getSupabaseAdmin();
  if (!db) return;
  await db.from("automations").update({ status: "paused", updated_at: new Date().toISOString() }).eq("id", automationId);
}

async function handleMessageEvent(event: NormalizedMessageEvent): Promise<"handled" | "deduped" | "skipped"> {
  // Ignore echoes (messages sent by the account itself).
  if (event.isEcho) return "skipped";

  const mid = event.mid ?? `${event.senderId}:${event.timestamp ?? "no-ts"}:${event.quickReplyPayload ?? event.text ?? "msg"}`;
  const key = messageIdempotencyKey(event.igUserId, mid);
  const claimed = await markProcessedEvent({
    idempotencyKey: key,
    eventType: "message",
    igUserId: event.igUserId,
    payload: event.raw,
  });
  if (!claimed) {
    await logEvent({ source: "system", eventType: "queue.duplicate_ignored", status: "skipped",
      summary: "Duplicate messaging webhook ignored." });
    return "deduped";
  }

  // Postback / quick reply -> continue the flow (send main DM).
  if (event.quickReplyPayload) {
    if (event.quickReplyPayload.startsWith("replyora:flow:")) {
      if (!await resumeButton(event, key)) {
        await logEvent({ source: "system", eventType: "flow.button_ignored", status: "skipped",
          summary: "No matching, eligible flow button wait." });
        return "skipped";
      }
      return "handled";
    }
    // Attribute a tap only to a button we actually sent to this account/commenter.
    const match = /^replyora:auto:([a-f0-9-]{36}):comment:([0-9]+)$/i.exec(event.quickReplyPayload);
    const db = getSupabaseAdmin();
    let automationId: string | null = null;
    if (db && match && event.senderId && event.recipientId === event.igUserId) {
      const { data } = await db.from("send_queue").select("automation_id, payload")
        .eq("idempotency_key", `send:private_reply:${event.igUserId}:${match[2]}:${match[1]}`)
        .eq("kind", "opening_dm").eq("status", "sent").maybeSingle();
      if (data?.payload?.button?.payload === event.quickReplyPayload && data.payload.button.type === "quick_reply" &&
          (!data.payload.commenterId || data.payload.commenterId === event.senderId)) {
        automationId = data.automation_id;
      }
    }
    await logEvent({
      source: "instagram_webhook", eventType: "dm.postback_received", status: "ok",
      summary: "Button tap / quick reply received.", automationId, idempotencyKey: key,
    });
    const expiresAt = windowEnd(event.timestamp, "interaction");
    if (automationId && match && expiresAt) {
      await enqueueMainDmAfterPostback({
        igUserId: event.igUserId, senderId: event.senderId, automationId, commentId: match[2], postbackKey: key, expiresAt,
      });
    }
    return "handled";
  }

  // Plain DM keyword handling (basic). Only if automations exist for DM keywords.
  if (event.text) {
    await logEvent({
      source: "instagram_webhook",
      eventType: "dm.received",
      status: "info",
      summary: "Direct message received.",
      detail: "Stored as an event. DM-keyword automation matching is limited to configured rules.",
      contactLabel: event.senderId ? `IGSID ${event.senderId}` : null,
      idempotencyKey: key,
    });
    // DM keyword automations can be added here when enabled.
  }

  return "handled";
}

async function enqueueMainDmAfterPostback(params: {
  igUserId: string;
  senderId: string;
  automationId: string;
  commentId: string;
  postbackKey: string;
  expiresAt: string;
}): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const db = getSupabaseAdmin();
  if (!db) return;

  const { data } = await db.from("automations").select("*").eq("id", params.automationId).maybeSingle();
  if (!data) {
    await logEvent({
      source: "system",
      eventType: "dm.postback_automation_missing",
      status: "warning",
      summary: "Postback received but the automation no longer exists.",
      automationId: params.automationId,
      idempotencyKey: params.postbackKey,
    });
    return;
  }

  // Load raw row for status check.
  const status = String((data as Record<string, unknown>).status ?? "draft");
  if (status === "archived") {
    await logEvent({
      source: "system",
      eventType: "dm.postback_ignored_archived",
      status: "skipped",
      summary: "Postback ignored because the automation is archived.",
      automationId: params.automationId,
      automationName: String((data as Record<string, unknown>).name ?? "Automation"),
      idempotencyKey: params.postbackKey,
    });
    return;
  }

  const mainDmEnabled = (data as Record<string, unknown>).main_dm_enabled !== false;
  if (!mainDmEnabled) {
    await logEvent({
      source: "system",
      eventType: "dm.main_skipped_disabled",
      status: "info",
      summary: "Postback received but main DM is disabled for this automation.",
      automationId: params.automationId,
      automationName: String((data as Record<string, unknown>).name ?? "Automation"),
      idempotencyKey: params.postbackKey,
    });
    return;
  }

  // Respect follow gate mode.
  const followGateEnabled = (data as Record<string, unknown>).follow_gate_enabled === true;
  const followGateMode = String((data as Record<string, unknown>).follow_gate_mode ?? "unavailable");
  if (followGateEnabled && followGateMode === "official_verified") {
    // Official verification is only possible if an API capability is configured.
    // Since we cannot assume it exists, we block and log honestly.
    await logEvent({
      source: "system",
      eventType: "follow_gate.blocked_unavailable",
      status: "warning",
      summary: "Follow gate is set to official verification, but verified follow-check is not configured. Main DM was not sent.",
      detail: "Configure an officially supported follow-verification capability or switch to manual confirmation mode.",
      automationId: params.automationId,
      automationName: String((data as Record<string, unknown>).name ?? "Automation"),
      idempotencyKey: params.postbackKey,
    });
    return;
  }
  // manual_confirm / unavailable-with-soft-gate: the button tap itself is treated as the
  // confirmation step. We label this honestly in analytics (button tap / self-confirmed),
  // never as verified follow.

  const mainText = renderMainDmText({
    mainDmText: String((data as Record<string, unknown>).main_dm_text ?? ""),
    mainDmLinkUrl: await deliveryUrl(data.main_dm_link_url, params.automationId),
  } as Automation);

  if (!mainText.trim()) {
    await logEvent({
      source: "system",
      eventType: "dm.main_skipped_empty",
      status: "warning",
      summary: "Main DM was empty; nothing to send.",
      automationId: params.automationId,
      idempotencyKey: params.postbackKey,
    });
    return;
  }

  const sendKey = `send:main_dm:${params.igUserId}:${params.senderId}:${params.automationId}:${params.commentId}`;
  const enq = await enqueueSend({
    kind: "main_dm",
    automationId: params.automationId,
    contactLabel: `IGSID ${params.senderId}`,
    payload: {
      platform: "instagram",
      igUserId: params.igUserId,
      recipientId: params.senderId,
      automationId: params.automationId,
      commentId: params.commentId,
      expiresAt: params.expiresAt,
      messageKind: "main_dm",
      text: mainText,
      linkUrl: ((data as Record<string, unknown>).main_dm_link_url as string | null) ?? null,
    },
    payloadSummary: `Main DM after postback (automation ${params.automationId})`,
    idempotencyKey: sendKey,
    maxAttempts: 3,
  });

  await logEvent({
    source: "system",
    eventType: enq.ok ? (enq.deduped ? "queue.deduped" : "queue.enqueued") : "queue.enqueue_failed",
    status: enq.ok ? "ok" : "error",
    summary: enq.ok ? "Main DM queued after button tap." : "Failed to queue main DM after button tap.",
    detail: enq.ok ? undefined : (enq as { error: string }).error,
    automationId: params.automationId,
    automationName: String((data as Record<string, unknown>).name ?? "Automation"),
    contactLabel: `IGSID ${params.senderId}`,
    idempotencyKey: sendKey,
  });
}

/**
 * Send a queued message. This is called by the queue processor.
 * It uses the official Meta Graph API.
 */
export async function sendQueuePayload(queueRow: {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
  attempts: number;
}): Promise<{ ok: true; response: unknown } | { ok: false; error: string; category: string; retryable: boolean }> {
  const payload = queueRow.payload ?? {};
  const igUserId = String(payload.igUserId ?? "");
  const kind = String(payload.messageKind ?? queueRow.kind ?? "");

  if (env.server.forceTestMode) {
    return { ok: false, error: "Test mode is forced (REPLYORA_FORCE_TEST_MODE=true). No real message was sent.", category: "test_mode", retryable: false };
  }

  if (payload.expiresAt && !(Date.parse(String(payload.expiresAt)) > Date.now())) {
    return { ok: false, error: "The permitted messaging window expired.", category: "window_expired", retryable: false };
  }
  if (kind === "flow_action") return sendAction(queueRow.id, payload);

  if (!isMetaConfiguredForSending()) {
    return { ok: false, error: "Meta is not configured for sending (missing app credentials/token).", category: "config", retryable: false };
  }

  const token = await getConnectedAccountToken(igUserId);
  if (!token) {
    return { ok: false, error: "No connected Instagram token found for this account. Reconnect the account.", category: "auth", retryable: false };
  }

  try {
    if (kind === "private_reply" || kind === "opening_dm") {
      const commentId = String(payload.commentId ?? "");
      if (!commentId) return { ok: false, error: "Missing commentId for private reply.", category: "bad_request", retryable: false };
      const text = String(payload.text ?? "").trim();
      if (!text) return { ok: false, error: "Message text is empty.", category: "bad_request", retryable: false };

      // Instagram private reply to a comment.
      // Endpoint: POST /{ig-user-id}/messages
      // Recipient: { comment_id: "<COMMENT_ID>" }
      // Message: { text: "..." } and optionally quick_replies / attachment.
      // NOTE: Confirm current payload shape against Meta docs before production.
      const message: Record<string, unknown> = { text };
      const button = asObj(payload.button);
      if (button && typeof button.label === "string" && button.label.trim()) {
        if (button.type === "url" && typeof button.url === "string" && button.url.startsWith("https://")) {
          // URL button template (generic template) - only where supported.
          // Fallback: include URL in text.
          message["attachment"] = {
            type: "template",
            payload: {
              template_type: "button",
              text,
              buttons: [
                { type: "web_url", url: button.url, title: button.label.slice(0, 20) },
              ],
            },
          };
          delete message["text"];
        } else {
          // Quick reply (postback) - preferred for in-thread continuation.
          message["quick_replies"] = [
            {
              content_type: "text",
              title: String(button.label).slice(0, 20),
              payload: String(button.payload ?? `replyora:auto:${payload.automationId ?? "unknown"}`),
            },
          ];
        }
      }

      const response = await graphRequest<unknown>({
        method: "POST",
        path: `/${encodeURIComponent(igUserId)}/messages`,
        accessToken: token.accessToken,
        body: {
          recipient: { comment_id: commentId },
          message,
        },
      });
      return { ok: true, response };
    }

    if (kind === "main_dm" || kind === "postback_response" || kind === "follow_up_dm") {
      const recipientId = String(payload.recipientId ?? "");
      if (!recipientId) return { ok: false, error: "Missing recipientId for DM.", category: "bad_request", retryable: false };
      const text = String(payload.text ?? "").trim();
      if (!text) return { ok: false, error: "Message text is empty.", category: "bad_request", retryable: false };

      const button = asObj(payload.button);
      const message: Record<string, unknown> = { text };
      if (button.type === "quick_reply" && button.payload && button.label) {
        message.quick_replies = [{ content_type: "text", title: String(button.label).slice(0, 20), payload: button.payload }];
      }
      // Send DM within the allowed messaging window (requires prior user interaction).
      const response = await graphRequest<unknown>({
        method: "POST",
        path: `/${encodeURIComponent(igUserId)}/messages`,
        accessToken: token.accessToken,
        body: {
          recipient: { id: recipientId },
          message,
          // messaging_type can be required depending on API surface; keep default.
        },
      });
      return { ok: true, response };
    }

    if (kind === "public_comment_reply") {
      const commentId = String(payload.commentId ?? "");
      const text = String(payload.text ?? "").trim();
      if (!commentId) return { ok: false, error: "Missing commentId for public reply.", category: "bad_request", retryable: false };
      if (!text) return { ok: false, error: "Reply text is empty.", category: "bad_request", retryable: false };

      // Public reply to a comment: POST /{comment-id}/replies?message=...
      // This requires instagram_business_manage_comments permission.
      const response = await graphRequest<unknown>({
        method: "POST",
        path: `/${encodeURIComponent(commentId)}/replies`,
        accessToken: token.accessToken,
        body: { message: text },
      });
      return { ok: true, response };
    }

    return { ok: false, error: `Unsupported message kind: ${kind}`, category: "bad_request", retryable: false };
  } catch (e) {
    const err = e as { message?: string; status?: number; code?: number; name?: string };
    const category = classifyError(err);
    return {
      ok: false,
      error: err?.message ?? "Send failed.",
      category: category.category,
      retryable: category.retryable,
    };
  }
}

function isMetaConfiguredForSending(): boolean {
  return Boolean(env.server.metaAppId && env.server.metaAppSecret);
}

function classifyError(err: { status?: number; code?: number; message?: string; name?: string }): { category: string; retryable: boolean } {
  const status = err.status ?? 0;
  const code = err.code;
  if (status === 429 || code === 4 || code === 17 || code === 32 || code === 613) return { category: "rate_limit", retryable: true };
  if (status === 401 || code === 190) return { category: "auth", retryable: false };
  if (status === 403 || code === 10 || code === 200 || code === 230) return { category: "permission", retryable: false };
  if (status === 400 || code === 100) return { category: "bad_request", retryable: false };
  if (status >= 500 || code === 1 || code === 2) return { category: "server_error", retryable: true };
  if (status === 408) return { category: "timeout", retryable: true };
  return { category: "unknown", retryable: false };
}
