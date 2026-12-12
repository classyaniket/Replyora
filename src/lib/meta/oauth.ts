import { SignJWT, jwtVerify } from "jose";
import { randomBytes } from "crypto";
import { env, getMetaOAuthRedirectUri } from "@/lib/env";
import {
  DEFAULT_INSTAGRAM_SCOPES,
  INSTAGRAM_OAUTH_AUTHORIZE_URL,
  INSTAGRAM_OAUTH_LONG_LIVED_URL,
  INSTAGRAM_OAUTH_REFRESH_URL,
  INSTAGRAM_OAUTH_TOKEN_URL,
} from "./constants";
import type { MetaLongLivedTokenResponse, MetaMeResponse, MetaTokenResponse } from "./types";

const STATE_TTL_SECONDS = 10 * 60; // 10 minutes

function getStateSecret(): Uint8Array {
  const secret = env.server.sessionSecret;
  if (!secret) throw new Error("APP_SESSION_SECRET is not configured.");
  // Domain-separate from session tokens.
  return new TextEncoder().encode(`replyora-oauth-state:${secret}`);
}

export type OAuthStatePayload = {
  nonce: string;
  purpose: "instagram_connect";
  iat: number;
  exp: number;
};

export function generateNonce(): string {
  return randomBytes(24).toString("base64url");
}

export async function createSignedOAuthState(nonce: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return await new SignJWT({ nonce, purpose: "instagram_connect" as const })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt(now)
    .setExpirationTime(now + STATE_TTL_SECONDS)
    .setSubject("instagram_connect")
    .sign(getStateSecret());
}

export async function verifySignedOAuthState(state: string): Promise<OAuthStatePayload | null> {
  try {
    const { payload } = await jwtVerify(state, getStateSecret(), {
      algorithms: ["HS256"],
      subject: "instagram_connect",
    });
    if (payload.purpose !== "instagram_connect") return null;
    if (typeof payload.nonce !== "string" || !payload.nonce) return null;
    return {
      nonce: payload.nonce,
      purpose: "instagram_connect",
      iat: typeof payload.iat === "number" ? payload.iat : 0,
      exp: typeof payload.exp === "number" ? payload.exp : 0,
    };
  } catch {
    return null;
  }
}

export function buildInstagramAuthorizeUrl(params: {
  state: string;
  scopes?: readonly string[];
  redirectUri?: string;
}): string {
  const clientId = env.server.metaAppId;
  if (!clientId) throw new Error("META_APP_ID is not configured.");
  const redirectUri = params.redirectUri ?? getMetaOAuthRedirectUri();
  const scopes = (params.scopes?.length ? params.scopes : DEFAULT_INSTAGRAM_SCOPES).join(",");

  const url = new URL(INSTAGRAM_OAUTH_AUTHORIZE_URL);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", scopes);
  url.searchParams.set("state", params.state);
  // force_reauth can be useful for owner reconnection; leave off by default.
  return url.toString();
}

export async function exchangeCodeForShortLivedToken(code: string): Promise<MetaTokenResponse> {
  const clientId = env.server.metaAppId;
  const clientSecret = env.server.metaAppSecret;
  if (!clientId || !clientSecret) throw new Error("META_APP_ID / META_APP_SECRET are not configured.");

  const redirectUri = getMetaOAuthRedirectUri();
  const body = new URLSearchParams();
  body.set("client_id", clientId);
  body.set("client_secret", clientSecret);
  body.set("grant_type", "authorization_code");
  body.set("redirect_uri", redirectUri);
  body.set("code", code);

  const res = await fetch(INSTAGRAM_OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: body.toString(),
    cache: "no-store",
  });

  const json = (await res.json().catch(() => null)) as (MetaTokenResponse & { error?: unknown }) | null;
  if (!res.ok || !json?.access_token) {
    const msg =
      typeof json === "object" && json && "error_message" in json
        ? String((json as { error_message?: unknown }).error_message)
        : `Token exchange failed (${res.status}).`;
    throw new Error(msg);
  }
  return json;
}

export async function exchangeForLongLivedToken(shortLivedToken: string): Promise<MetaLongLivedTokenResponse> {
  const clientSecret = env.server.metaAppSecret;
  if (!clientSecret) throw new Error("META_APP_SECRET is not configured.");

  const url = new URL(INSTAGRAM_OAUTH_LONG_LIVED_URL);
  url.searchParams.set("grant_type", "ig_exchange_token");
  url.searchParams.set("client_secret", clientSecret);
  url.searchParams.set("access_token", shortLivedToken);

  const res = await fetch(url.toString(), { method: "GET", cache: "no-store", headers: { Accept: "application/json" } });
  const json = (await res.json().catch(() => null)) as (MetaLongLivedTokenResponse & { error?: unknown }) | null;
  if (!res.ok || !json?.access_token) {
    throw new Error(`Long-lived token exchange failed (${res.status}).`);
  }
  return json;
}

export async function refreshLongLivedToken(longLivedToken: string): Promise<MetaLongLivedTokenResponse> {
  const url = new URL(INSTAGRAM_OAUTH_REFRESH_URL);
  url.searchParams.set("grant_type", "ig_refresh_token");
  url.searchParams.set("access_token", longLivedToken);

  const res = await fetch(url.toString(), { method: "GET", cache: "no-store", headers: { Accept: "application/json" } });
  const json = (await res.json().catch(() => null)) as (MetaLongLivedTokenResponse & { error?: unknown }) | null;
  if (!res.ok || !json?.access_token) {
    throw new Error(`Token refresh failed (${res.status}).`);
  }
  return json;
}

export async function fetchInstagramProfile(accessToken: string): Promise<MetaMeResponse> {
  // Use graph.instagram.com/me. Field availability depends on permissions and account type.
  const url = new URL("https://graph.instagram.com/me");
  url.searchParams.set(
    "fields",
    [
      "id",
      "user_id",
      "username",
      "name",
      "account_type",
      "profile_picture_url",
      "followers_count",
      "follows_count",
      "media_count",
    ].join(","),
  );
  url.searchParams.set("access_token", accessToken);

  const res = await fetch(url.toString(), { method: "GET", cache: "no-store", headers: { Accept: "application/json" } });
  const json = (await res.json().catch(() => null)) as (MetaMeResponse & { error?: { message?: string } }) | null;
  if (!res.ok || !json?.id) {
    throw new Error(json?.error?.message || `Failed to fetch Instagram profile (${res.status}).`);
  }
  return json;
}

export function computeTokenExpiry(expiresInSeconds?: number | null): string | null {
  if (!expiresInSeconds || !Number.isFinite(expiresInSeconds) || expiresInSeconds <= 0) return null;
  return new Date(Date.now() + expiresInSeconds * 1000).toISOString();
}
