import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { buildInstagramAuthorizeUrl, createSignedOAuthState, generateNonce } from "@/lib/meta/oauth";
import { isMetaConfigured, getMetaOAuthRedirectUri } from "@/lib/env";

const STATE_COOKIE = "replyora_oauth_state";

export async function GET(_req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.redirect(new URL("/login?next=/settings/connection", _req.url));
  }

  if (!isMetaConfigured()) {
    return NextResponse.redirect(new URL("/settings/connection?error=meta_not_configured", _req.url));
  }

  try {
    const nonce = generateNonce();
    const state = await createSignedOAuthState(nonce);
    const url = buildInstagramAuthorizeUrl({ state, redirectUri: getMetaOAuthRedirectUri() });

    const res = NextResponse.redirect(url);
    res.cookies.set(STATE_COOKIE, nonce, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/meta/oauth",
      maxAge: 10 * 60, // 10 minutes
    });
    return res;
  } catch (e) {
    const message = e instanceof Error ? e.message : "Failed to start OAuth.";
    return NextResponse.redirect(new URL(`/settings/connection?error=${encodeURIComponent(message.slice(0, 200))}`, _req.url));
  }
}
