import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import type { Automation } from "@/types";
import { randomUUID } from "crypto";

export type AutomationInput = Omit<Automation, "id" | "createdAt" | "updatedAt" | "lastTriggeredAt" | "stats"> & {
  id?: string;
};

function toRow(input: AutomationInput) {
  return {
    id: input.id ?? randomUUID(),
    name: input.name,
    status: input.status,
    trigger_scope: input.triggerScope,
    post_id: input.postId ?? null,
    post_label: input.postLabel ?? null,
    match_mode: input.matchMode,
    keywords: input.keywords ?? [],
    keyword_match_type: input.keywordMatchType,
    case_insensitive: input.caseInsensitive,
    exclude_keywords: input.excludeKeywords ?? [],
    ignore_comment_replies: input.ignoreCommentReplies,
    public_reply_enabled: input.publicReplyEnabled,
    public_reply_variants: input.publicReplyVariants ?? [],
    opening_dm_enabled: input.openingDmEnabled,
    opening_dm_text_variants: input.openingDmTextVariants ?? [],
    opening_button_label: input.openingButtonLabel,
    opening_button_type: input.openingButtonType,
    opening_button_url: input.openingButtonUrl ?? null,
    main_dm_enabled: input.mainDmEnabled,
    main_dm_text: input.mainDmText,
    main_dm_link_url: input.mainDmLinkUrl ?? null,
    main_dm_link_title: input.mainDmLinkTitle ?? null,
    follow_gate_enabled: input.followGateEnabled,
    follow_gate_mode: input.followGateMode,
    follow_up_enabled: input.followUpEnabled,
    follow_up_delay_minutes: input.followUpDelayMinutes,
    follow_up_text: input.followUpText ?? null,
    safety_hourly_cap: input.safetyHourlyCap,
    updated_at: new Date().toISOString(),
  };
}

export async function createAutomation(input: AutomationInput): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase is not configured." };
  const db = getSupabaseAdmin();
  if (!db) return { ok: false, error: "Supabase admin client unavailable." };
  const row = { ...toRow(input), created_at: new Date().toISOString(), stats: { triggered: 0, keywordMatches: 0, dmsSent: 0, dmsFailed: 0, buttonTaps: 0, linkClicks: 0 } };
  const { data, error } = await db.from("automations").insert(row).select("id").single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, id: String(data.id) };
}

export async function updateAutomation(id: string, input: AutomationInput): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase is not configured." };
  const db = getSupabaseAdmin();
  if (!db) return { ok: false, error: "Supabase admin client unavailable." };
  const row = toRow({ ...input, id });
  const { error } = await db.from("automations").update(row).eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function setAutomationStatus(id: string, status: Automation["status"]): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase is not configured." };
  const db = getSupabaseAdmin();
  if (!db) return { ok: false, error: "Supabase admin client unavailable." };
  const { error } = await db.from("automations").update({ status, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function deleteAutomation(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase is not configured." };
  const db = getSupabaseAdmin();
  if (!db) return { ok: false, error: "Supabase admin client unavailable." };
  const { error } = await db.from("automations").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function duplicateAutomation(id: string): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) return { ok: false, error: "Supabase is not configured." };
  const db = getSupabaseAdmin();
  if (!db) return { ok: false, error: "Supabase admin client unavailable." };
  const { data, error } = await db.from("automations").select("*").eq("id", id).maybeSingle();
  if (error || !data) return { ok: false, error: error?.message ?? "Automation not found." };
  const copy = { ...data };
  delete copy.id;
  copy.name = `${String(copy.name ?? "Automation")} (copy)`;
  copy.status = "draft";
  copy.created_at = new Date().toISOString();
  copy.updated_at = new Date().toISOString();
  copy.last_triggered_at = null;
  copy.stats = { triggered: 0, keywordMatches: 0, dmsSent: 0, dmsFailed: 0, buttonTaps: 0, linkClicks: 0 };
  const { data: inserted, error: insertErr } = await db.from("automations").insert(copy).select("id").single();
  if (insertErr) return { ok: false, error: insertErr.message };
  return { ok: true, id: String(inserted.id) };
}
