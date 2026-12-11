import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import {
  verifySignedOAuthState,
  exchangeCodeForShortLivedToken,
  exchangeForLongLivedToken,
  fetchInstagramProfile,
  computeTokenExpiry,
} from "@/lib/meta/oauth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isSupabaseConfigured, isTokenEncryptionConfigured } from "@/lib/env";
import { encryptToken } from "@/lib/crypto/token-encryption";
import { logEvent } from "@/lib/analytics/log";

const STATE_COOKIE = "replyora_oauth_state";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.redirect(new URL("/login?next=/settings/connection", req.url));
  }

  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  const errorReason = url.searchParams.get("error_reason");
  const errorDescription = url.searchParams.get("error_description");

  if (error) {
    const msg = errorDescription || errorReason || error;
    return redirectWithError(req, `Meta OAuth error: ${msg}`);
  }

  if (!code || !state) {
    return redirectWithError(req, "Missing OAuth code or state.");
  }

  const cookieNonce = req.cookies.get(STATE_COOKIE)?.value;
  if (!cookieNonce) {
    return redirectWithError(req, "Missing OAuth state cookie. Please try connecting again.");
  }

  const statePayload = await verifySignedOAuthState(state);
  if (!statePayload) {
    return redirectWithError(req, "Invalid or expired OAuth state. Please try again.");
  }
  if (statePayload.nonce !== cookieNonce) {
    return redirectWithError(req, "OAuth state mismatch. Please try again.");
  }

  if (!isSupabaseConfigured()) {
    return redirectWithError(req, "Supabase is not configured. Set Supabase env vars before connecting Instagram.");
  }
  if (!isTokenEncryptionConfigured()) {
    return redirectWithError(req, "TOKEN_ENCRYPTION_KEY is not configured. Set it before connecting Instagram.");
  }

  try {
    // 1) Exchange code for short-lived token.
    const shortLived = await exchangeCodeForShortLivedToken(code);

    // 2) Exchange for long-lived token.
    const longLived = await exchangeForLongLivedToken(shortLived.access_token);

    // 3) Fetch profile.
    const profile = await fetchInstagramProfile(longLived.access_token);
    const igUserId = String(profile.user_id ?? profile.id ?? shortLived.user_id ?? "");
    if (!igUserId) {
      return redirectWithError(req, "Connected but could not determine Instagram user ID. Please try again.");
    }
    const username = profile.username ?? null;
    const name = profile.name ?? null;
    const accountType = profile.account_type ?? null;

    // 4) Store account + encrypted token.
    const db = getSupabaseAdmin();
    if (!db) return redirectWithError(req, "Supabase admin client unavailable.");

    const expiresAt = computeTokenExpiry(longLived.expires_in ?? null);
    const scopesFromUrl = String(url.searchParams.get("granted_scopes") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const scopes = scopesFromUrl.length > 0 ? scopesFromUrl : (shortLived.permissions ?? []);

    // Upsert connected account.
    const { data: accountRow, error: accountErr } = await db
      .from("connected_accounts")
      .upsert(
        {
          platform: "instagram",
          ig_user_id: igUserId,
          username,
          name,
          account_type: accountType,
          profile_picture_url: profile.profile_picture_url ?? null,
          followers_count: profile.followers_count ?? null,
          media_count: profile.media_count ?? null,
          token_expires_at: expiresAt,
          granted_scopes: scopes,
          status: "connected",
          connected_at: new Date().toISOString(),
          last_checked_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "ig_user_id" },
      )
      .select("id")
      .single();

    if (accountErr || !accountRow) {
      return redirectWithError(req, `Failed to save connected account: ${accountErr?.message ?? "unknown error"}`);
    }

    const encrypted = encryptToken(longLived.access_token);
    const { error: tokenErr } = await db
      .from("instagram_tokens")
      .upsert(
        {
          account_id: accountRow.id,
          ig_user_id: igUserId,
          access_token_encrypted: encrypted,
          token_type: longLived.token_type ?? "bearer",
          expires_at: expiresAt,
          scopes,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "account_id" },
      );

    if (tokenErr) {
      return redirectWithError(req, `Account connected but token storage failed: ${tokenErr.message}`);
    }

    await logEvent({
      source: "owner_action",
      eventType: "account.connected",
      status: "ok",
      summary: `Instagram account connected${username ? `: @${username}` : ""}.`,
      detail: `IG user ID ${igUserId}. Token stored encrypted.`,
      meta: { igUserId, username, accountType, scopesCount: scopes.length },
    });

    const res = NextResponse.redirect(new URL("/settings/connection?connected=1", req.url));
    // Clear the state cookie.
    res.cookies.set(STATE_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/meta/oauth", maxAge: 0 });
    return res;
  } catch (e) {
    const message = e instanceof Error ? e.message : "OAuth callback failed.";
    await logEvent({
      source: "system",
      eventType: "account.connect_failed",
      status: "error",
      summary: "Instagram OAuth callback failed.",
      detail: message.slice(0, 500),
    }).catch(() => {});
    return redirectWithError(req, message);
  }
}

function redirectWithError(req: NextRequest, message: string): NextResponse {
  const res = NextResponse.redirect(new URL(`/settings/connection?error=${encodeURIComponent(message.slice(0, 300))}`, req.url));
  res.cookies.set(STATE_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/meta/oauth", maxAge: 0 });
  return res;
}
