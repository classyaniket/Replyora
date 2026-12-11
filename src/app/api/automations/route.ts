import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { listAutomations } from "@/lib/data";
import { createAutomation } from "@/lib/automations/store";
import { isSupabaseConfigured } from "@/lib/env";
import type { Automation } from "@/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  const result = await listAutomations();
  return NextResponse.json({ ok: true, ...result });
}

function cleanString(v: unknown, max = 500): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}
function cleanOptionalString(v: unknown, max = 500): string | null {
  const s = cleanString(v, max);
  return s ? s : null;
}
function cleanStringArray(v: unknown, maxItems = 50, maxLen = 200): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is string => typeof x === "string")
    .map((s) => s.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}
function cleanBool(v: unknown, fallback: boolean): boolean {
  return typeof v === "boolean" ? v : fallback;
}
function cleanInt(v: unknown, fallback: number, min: number, max: number): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

function parseAutomationInput(body: Record<string, unknown>): Omit<Automation, "id" | "createdAt" | "updatedAt" | "lastTriggeredAt" | "stats"> {
  const status = cleanString(body.status, 30) as Automation["status"];
  const triggerScope = cleanString(body.triggerScope, 30) as Automation["triggerScope"];
  const matchMode = cleanString(body.matchMode, 30) as Automation["matchMode"];
  const keywordMatchType = cleanString(body.keywordMatchType, 30) as Automation["keywordMatchType"];
  const openingButtonType = cleanString(body.openingButtonType, 30) as Automation["openingButtonType"];
  const followGateMode = cleanString(body.followGateMode, 40) as Automation["followGateMode"];

  return {
    name: cleanString(body.name, 120) || "Untitled automation",
    status: ["draft", "active", "paused", "needs_attention", "error", "archived"].includes(status) ? status : "draft",
    triggerScope: ["specific_post", "next_post", "all_posts"].includes(triggerScope) ? triggerScope : "specific_post",
    postId: cleanOptionalString(body.postId, 120),
    postLabel: cleanOptionalString(body.postLabel, 200),
    matchMode: ["any", "keywords"].includes(matchMode) ? matchMode : "keywords",
    keywords: cleanStringArray(body.keywords, 50, 100),
    keywordMatchType: ["contains", "exact"].includes(keywordMatchType) ? keywordMatchType : "contains",
    caseInsensitive: cleanBool(body.caseInsensitive, true),
    excludeKeywords: cleanStringArray(body.excludeKeywords, 50, 100),
    ignoreCommentReplies: cleanBool(body.ignoreCommentReplies, true),
    publicReplyEnabled: cleanBool(body.publicReplyEnabled, false),
    publicReplyVariants: cleanStringArray(body.publicReplyVariants, 20, 300),
    openingDmEnabled: cleanBool(body.openingDmEnabled, true),
    openingDmTextVariants: cleanStringArray(body.openingDmTextVariants, 20, 1000),
    openingButtonLabel: cleanString(body.openingButtonLabel, 20) || "Send me the link",
    openingButtonType: ["quick_reply", "url"].includes(openingButtonType) ? openingButtonType : "quick_reply",
    openingButtonUrl: cleanOptionalString(body.openingButtonUrl, 2000),
    mainDmEnabled: cleanBool(body.mainDmEnabled, true),
    mainDmText: cleanString(body.mainDmText, 2000),
    mainDmLinkUrl: cleanOptionalString(body.mainDmLinkUrl, 2000),
    mainDmLinkTitle: cleanOptionalString(body.mainDmLinkTitle, 80),
    followGateEnabled: cleanBool(body.followGateEnabled, false),
    followGateMode: ["unavailable", "manual_confirm", "official_verified"].includes(followGateMode) ? followGateMode : "unavailable",
    followUpEnabled: cleanBool(body.followUpEnabled, false),
    followUpDelayMinutes: cleanInt(body.followUpDelayMinutes, 60, 1, 24 * 60),
    followUpText: cleanOptionalString(body.followUpText, 1000),
    safetyHourlyCap: cleanInt(body.safetyHourlyCap, 50, 1, 500),
  };
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase is not configured. Connect Supabase to save automations." }, { status: 503 });
  }

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: "Invalid JSON." }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ ok: false, error: "Invalid body." }, { status: 400 });
  }

  const input = parseAutomationInput(body as Record<string, unknown>);
  const result = await createAutomation(input);
  if (!result.ok) return NextResponse.json(result, { status: 500 });
  return NextResponse.json(result, { status: 201 });
}
