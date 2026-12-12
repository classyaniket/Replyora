import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import {
  demoAutomations,
  demoContacts,
  demoDailyMetrics,
  demoEvents,
  demoFaqs,
  demoForms,
  demoQueue,
  demoResources,
} from "@/lib/demo-data";
import type { Automation, Contact, DailyMetric, EventLogItem, FaqItem, FormDef, QueueItem, ResourceLink } from "@/types";

export type DataSource = "demo" | "database";

export type ListResult<T> = { source: DataSource; items: T[]; notice?: string };

const DEMO_NOTICE =
  "Sample data is shown because Supabase is not configured. Connect Supabase to store and display real events.";

function okDemo<T>(items: T[]): ListResult<T> {
  return { source: "demo", items, notice: DEMO_NOTICE };
}

export async function listAutomations(): Promise<ListResult<Automation>> {
  const db = getSupabaseAdmin();
  if (!db) return okDemo(demoAutomations);
  const { data, error } = await db
    .from("automations")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(200);
  if (error || !data) return okDemo(demoAutomations);
  return { source: "database", items: data.map(mapAutomationRow) };
}

export async function getAutomation(id: string): Promise<{ source: DataSource; item: Automation | null; notice?: string }> {
  const db = getSupabaseAdmin();
  if (!db) {
    const item = demoAutomations.find((a) => a.id === id) ?? null;
    return { source: "demo", item, notice: DEMO_NOTICE };
  }
  const { data, error } = await db.from("automations").select("*").eq("id", id).maybeSingle();
  if (error) return { source: "database", item: null };
  return { source: "database", item: data ? mapAutomationRow(data) : null };
}

export async function listContacts(): Promise<ListResult<Contact>> {
  const db = getSupabaseAdmin();
  if (!db) return okDemo(demoContacts);
  const { data, error } = await db
    .from("contacts")
    .select("*")
    .order("last_seen_at", { ascending: false })
    .limit(500);
  if (error || !data) return okDemo(demoContacts);
  return { source: "database", items: data.map(mapContactRow) };
}

export async function getContact(id: string): Promise<{ source: DataSource; item: Contact | null; notice?: string }> {
  const db = getSupabaseAdmin();
  if (!db) return { source: "demo", item: demoContacts.find((c) => c.id === id) ?? null, notice: DEMO_NOTICE };
  const { data, error } = await db.from("contacts").select("*").eq("id", id).maybeSingle();
  if (error) return { source: "database", item: null };
  return { source: "database", item: data ? mapContactRow(data) : null };
}

export async function listEvents(limit = 100): Promise<ListResult<EventLogItem>> {
  const db = getSupabaseAdmin();
  if (!db) return okDemo(demoEvents.slice(0, limit));
  const { data, error } = await db
    .from("event_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error || !data) return okDemo(demoEvents.slice(0, limit));
  return { source: "database", items: data.map(mapEventRow) };
}

export async function listQueue(): Promise<ListResult<QueueItem>> {
  const db = getSupabaseAdmin();
  if (!db) return okDemo(demoQueue);
  const { data, error } = await db
    .from("send_queue")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error || !data) return okDemo(demoQueue);
  return { source: "database", items: data.map(mapQueueRow) };
}

export async function listDailyMetrics(days = 14): Promise<ListResult<DailyMetric>> {
  const db = getSupabaseAdmin();
  if (!db) return okDemo(demoDailyMetrics.slice(-days));
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data, error } = await db
    .from("analytics_daily")
    .select("*")
    .gte("date", since)
    .order("date", { ascending: true })
    .limit(days);
  if (error || !data) return okDemo(demoDailyMetrics.slice(-days));
  return { source: "database", items: data.map(mapDailyMetricRow) };
}

export async function listFaqs(): Promise<ListResult<FaqItem>> {
  const db = getSupabaseAdmin();
  if (!db) return okDemo(demoFaqs);
  const { data, error } = await db.from("faq_items").select("*").order("updated_at", { ascending: false }).limit(200);
  if (error || !data) return okDemo(demoFaqs);
  return { source: "database", items: data.map(mapFaqRow) };
}

export async function listResources(): Promise<ListResult<ResourceLink>> {
  const db = getSupabaseAdmin();
  if (!db) return okDemo(demoResources);
  const { data, error } = await db.from("resource_links").select("*").order("created_at", { ascending: false }).limit(200);
  if (error || !data) return okDemo(demoResources);
  return { source: "database", items: data.map(mapResourceRow) };
}

export async function listForms(): Promise<ListResult<FormDef>> {
  const db = getSupabaseAdmin();
  if (!db) return okDemo(demoForms);
  const { data, error } = await db.from("forms").select("*").order("updated_at", { ascending: false }).limit(200);
  if (error || !data) return okDemo(demoForms);
  return { source: "database", items: data.map(mapFormRow) };
}

export function getDataSource(): DataSource {
  return isSupabaseConfigured() ? "database" : "demo";
}

/* ------------------------- row mappers ------------------------- */

function asObj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
function asStr(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}
function asNullableStr(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}
function asBool(v: unknown, fallback = false): boolean {
  return typeof v === "boolean" ? v : fallback;
}
function asNum(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}
function asStrArr(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

function mapAutomationRow(row: unknown): Automation {
  const r = asObj(row);
  const stats = asObj(r.stats);
  return {
    id: asStr(r.id),
    name: asStr(r.name, "Untitled automation"),
    status: (asStr(r.status, "draft") as Automation["status"]),
    triggerScope: (asStr(r.trigger_scope, "specific_post") as Automation["triggerScope"]),
    postId: asNullableStr(r.post_id),
    postLabel: asNullableStr(r.post_label),
    matchMode: (asStr(r.match_mode, "keywords") as Automation["matchMode"]),
    keywords: asStrArr(r.keywords),
    keywordMatchType: (asStr(r.keyword_match_type, "contains") as Automation["keywordMatchType"]),
    caseInsensitive: asBool(r.case_insensitive, true),
    excludeKeywords: asStrArr(r.exclude_keywords),
    ignoreCommentReplies: asBool(r.ignore_comment_replies, true),
    publicReplyEnabled: asBool(r.public_reply_enabled, false),
    publicReplyVariants: asStrArr(r.public_reply_variants),
    openingDmEnabled: asBool(r.opening_dm_enabled, true),
    openingDmTextVariants: asStrArr(r.opening_dm_text_variants),
    openingButtonLabel: asStr(r.opening_button_label, "Send me the link"),
    openingButtonType: (asStr(r.opening_button_type, "quick_reply") as Automation["openingButtonType"]),
    openingButtonUrl: asNullableStr(r.opening_button_url),
    mainDmEnabled: asBool(r.main_dm_enabled, true),
    mainDmText: asStr(r.main_dm_text, ""),
    mainDmLinkUrl: asNullableStr(r.main_dm_link_url),
    mainDmLinkTitle: asNullableStr(r.main_dm_link_title),
    followGateEnabled: asBool(r.follow_gate_enabled, false),
    followGateMode: (asStr(r.follow_gate_mode, "unavailable") as Automation["followGateMode"]),
    followUpEnabled: asBool(r.follow_up_enabled, false),
    followUpDelayMinutes: asNum(r.follow_up_delay_minutes, 60),
    followUpText: asNullableStr(r.follow_up_text),
    safetyHourlyCap: asNum(r.safety_hourly_cap, 50),
    createdAt: asStr(r.created_at, new Date().toISOString()),
    updatedAt: asStr(r.updated_at, new Date().toISOString()),
    lastTriggeredAt: asNullableStr(r.last_triggered_at),
    stats: {
      triggered: asNum(stats.triggered, 0),
      keywordMatches: asNum(stats.keywordMatches, 0),
      dmsSent: asNum(stats.dmsSent, 0),
      dmsFailed: asNum(stats.dmsFailed, 0),
      buttonTaps: asNum(stats.buttonTaps, 0),
      linkClicks: asNum(stats.linkClicks, 0),
    },
  };
}

function mapContactRow(row: unknown): Contact {
  const r = asObj(row);
  return {
    id: asStr(r.id),
    igUserId: asNullableStr(r.ig_user_id),
    username: asNullableStr(r.username),
    displayName: asNullableStr(r.display_name),
    firstSeenAt: asStr(r.first_seen_at, new Date().toISOString()),
    lastSeenAt: asStr(r.last_seen_at, new Date().toISOString()),
    lastEventType: asNullableStr(r.last_event_type),
    tags: asStrArr(r.tags),
    notes: asNullableStr(r.notes),
    automationCount: asNum(r.automation_count, 0),
    messageCount: asNum(r.message_count, 0),
  };
}

function mapEventRow(row: unknown): EventLogItem {
  const r = asObj(row);
  return {
    id: asStr(r.id),
    createdAt: asStr(r.created_at, new Date().toISOString()),
    source: (asStr(r.source, "system") as EventLogItem["source"]),
    eventType: asStr(r.event_type, "unknown"),
    automationId: asNullableStr(r.automation_id),
    automationName: asNullableStr(r.automation_name),
    contactId: asNullableStr(r.contact_id),
    contactLabel: asNullableStr(r.contact_label),
    status: (asStr(r.status, "info") as EventLogItem["status"]),
    summary: asStr(r.summary, ""),
    detail: asNullableStr(r.detail),
    idempotencyKey: asNullableStr(r.idempotency_key),
  };
}

function mapQueueRow(row: unknown): QueueItem {
  const r = asObj(row);
  return {
    id: asStr(r.id),
    createdAt: asStr(r.created_at, new Date().toISOString()),
    runAt: asStr(r.run_at, new Date().toISOString()),
    kind: (asStr(r.kind, "private_reply") as QueueItem["kind"]),
    automationId: asNullableStr(r.automation_id),
    contactLabel: asNullableStr(r.contact_label),
    status: (asStr(r.status, "queued") as QueueItem["status"]),
    attempts: asNum(r.attempts, 0),
    lastError: asNullableStr(r.last_error),
    payloadSummary: asStr(r.payload_summary, ""),
  };
}

function mapDailyMetricRow(row: unknown): DailyMetric {
  const r = asObj(row);
  return {
    date: asStr(r.date),
    commentsReceived: asNum(r.comments_received, 0),
    keywordMatches: asNum(r.keyword_matches, 0),
    automationsTriggered: asNum(r.automations_triggered, 0),
    privateRepliesSent: asNum(r.private_replies_sent, 0),
    privateRepliesFailed: asNum(r.private_replies_failed, 0),
    openingDmsSent: asNum(r.opening_dms_sent, 0),
    buttonTaps: asNum(r.button_taps, 0),
    mainDmsSent: asNum(r.main_dms_sent, 0),
    mainDmsFailed: asNum(r.main_dms_failed, 0),
    followUpsScheduled: asNum(r.follow_ups_scheduled, 0),
    followUpsSent: asNum(r.follow_ups_sent, 0),
    followUpsCancelled: asNum(r.follow_ups_cancelled, 0),
    linkClicks: asNum(r.link_clicks, 0),
    duplicateEventsIgnored: asNum(r.duplicate_events_ignored, 0),
    rateLimitedEvents: asNum(r.rate_limited_events, 0),
  };
}

function mapFaqRow(row: unknown): FaqItem {
  const r = asObj(row);
  return {
    id: asStr(r.id),
    question: asStr(r.question),
    answer: asStr(r.answer),
    matchMode: (asStr(r.match_mode, "contains") as FaqItem["matchMode"]),
    keywords: asStrArr(r.keywords),
    enabled: asBool(r.enabled, true),
    updatedAt: asStr(r.updated_at, new Date().toISOString()),
  };
}

function mapResourceRow(row: unknown): ResourceLink {
  const r = asObj(row);
  return {
    id: asStr(r.id),
    label: asStr(r.label),
    url: asStr(r.url),
    category: asNullableStr(r.category),
    notes: asNullableStr(r.notes),
    createdAt: asStr(r.created_at, new Date().toISOString()),
    clicks: asNum(r.clicks, 0),
  };
}

function mapFormRow(row: unknown): FormDef {
  const r = asObj(row);
  const fields = Array.isArray(r.fields) ? (r.fields as FormDef["fields"]) : [];
  return {
    id: asStr(r.id),
    name: asStr(r.name),
    status: (asStr(r.status, "draft") as FormDef["status"]),
    description: asNullableStr(r.description),
    fields,
    submissionCount: asNum(r.submission_count, 0),
    createdAt: asStr(r.created_at, new Date().toISOString()),
    updatedAt: asStr(r.updated_at, new Date().toISOString()),
  };
}
