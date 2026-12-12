import { NextRequest, NextResponse } from "next/server";
import { verifyOwnerPassword } from "@/lib/auth/owner";
import { createSessionToken, sessionCookieOptions } from "@/lib/auth/session";
import { isOwnerAuthConfigured } from "@/lib/env";

// Simple in-memory rate limit (best-effort, per server instance).
const attempts = new Map<string, { count: number; resetAt: number }>();
function rateLimit(ip: string): boolean {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const max = 20;
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt < now) {
    attempts.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= max;
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(ip)) {
    return NextResponse.json({ ok: false, error: "Too many login attempts. Try again later." }, { status: 429 });
  }

  if (!isOwnerAuthConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Owner auth is not configured. Set APP_SESSION_SECRET and OWNER_PASSWORD (or OWNER_PASSWORD_HASH) in environment variables." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const password = typeof (body as { password?: unknown })?.password === "string" ? (body as { password: string }).password : "";
  if (!password) {
    return NextResponse.json({ ok: false, error: "Password is required." }, { status: 400 });
  }

  const result = verifyOwnerPassword(password);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.reason ?? "Invalid credentials." }, { status: 401 });
  }

  const token = await createSessionToken();
  const res = NextResponse.json({ ok: true });
  const opts = sessionCookieOptions();
  res.cookies.set(opts.name, token, {
    httpOnly: opts.httpOnly,
    secure: opts.secure,
    sameSite: opts.sameSite,
    path: opts.path,
    maxAge: opts.maxAge,
  });
  return res;
}
