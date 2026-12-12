import type { Automation } from "@/types";

export type MatchInput = {
  text: string;
  isReplyToComment?: boolean;
};

export type MatchResult = {
  matched: boolean;
  reason: string;
  matchedKeyword?: string | null;
};

function normalize(s: string, caseInsensitive: boolean): string {
  const t = s.trim().replace(/\s+/g, " ");
  return caseInsensitive ? t.toLowerCase() : t;
}

function includesPhrase(haystack: string, needle: string): boolean {
  // Phrase/word-boundary-aware contains. For emoji or non-word tokens, fall back to simple includes.
  if (!needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Use unicode-aware boundaries where possible; also allow start/end/punctuation/space.
  try {
    const re = new RegExp(`(^|[^\\p{L}\\p{N}_])${escaped}([^\\p{L}\\p{N}_]|$)`, "u");
    return re.test(haystack);
  } catch {
    return haystack.includes(needle);
  }
}

export function automationMatchesScope(automation: Pick<Automation, "triggerScope" | "postId">, mediaId: string | null | undefined): boolean {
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

export function matchAutomation(automation: Pick<Automation,
  "matchMode" | "keywords" | "keywordMatchType" | "caseInsensitive" | "excludeKeywords" | "ignoreCommentReplies" | "status"
>, input: MatchInput): MatchResult {
  if (automation.status !== "active") {
    return { matched: false, reason: `Automation is not active (status: ${automation.status}).` };
  }

  if (automation.ignoreCommentReplies && input.isReplyToComment) {
    return { matched: false, reason: "Comment is a reply to another comment and reply-comments are ignored." };
  }

  const text = normalize(input.text ?? "", automation.caseInsensitive);

  if (!text) {
    return { matched: false, reason: "Comment text is empty." };
  }

  // Exclude terms first.
  for (const raw of automation.excludeKeywords ?? []) {
    const ex = normalize(raw, automation.caseInsensitive);
    if (!ex) continue;
    const hit = automation.keywordMatchType === "exact" ? text === ex : includesPhrase(text, ex) || text.includes(ex);
    if (hit) {
      return { matched: false, reason: `Excluded term matched: "${raw}".`, matchedKeyword: raw };
    }
  }

  if (automation.matchMode === "any") {
    return { matched: true, reason: "Matched: any comment.", matchedKeyword: null };
  }

  const keywords = (automation.keywords ?? []).map((k) => k.trim()).filter(Boolean);
  if (keywords.length === 0) {
    return { matched: false, reason: "No keywords configured." };
  }

  for (const raw of keywords) {
    const kw = normalize(raw, automation.caseInsensitive);
    if (!kw) continue;
    if (automation.keywordMatchType === "exact") {
      if (text === kw) {
        return { matched: true, reason: `Exact keyword match: "${raw}".`, matchedKeyword: raw };
      }
    } else {
      // contains phrase
      if (includesPhrase(text, kw) || text.includes(kw)) {
        return { matched: true, reason: `Keyword phrase match: "${raw}".`, matchedKeyword: raw };
      }
    }
  }

  return { matched: false, reason: "No keyword matched." };
}

export function pickVariant(variants: string[] | undefined | null, seed?: string): string | null {
  const list = (variants ?? []).map((v) => v.trim()).filter(Boolean);
  if (list.length === 0) return null;
  if (list.length === 1) return list[0];
  // Deterministic-ish pick when seed is provided (so retries don't spam different variants),
  // otherwise random.
  if (seed) {
    let h = 0;
    for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
    return list[h % list.length];
  }
  return list[Math.floor(Math.random() * list.length)];
}

export function validateDriveOrHttpsUrl(url: string): { ok: boolean; reason?: string; normalized?: string; host?: string; isDrive?: boolean } {
  const trimmed = url.trim();
  if (!trimmed) return { ok: false, reason: "URL is empty." };
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: "URL is not valid." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, reason: "Only HTTPS URLs are allowed." };
  }
  const host = parsed.hostname.toLowerCase();
  const isDrive =
    host === "drive.google.com" ||
    host === "docs.google.com" ||
    host.endsWith(".googleusercontent.com");
  return { ok: true, normalized: parsed.toString(), host, isDrive };
}
