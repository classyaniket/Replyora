import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { processQueueBatch } from "@/lib/queue/processor";
import { getSession } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(req: NextRequest): boolean {
  // Allow either:
  // - owner session (manual trigger from dashboard)
  // - Authorization: Bearer <CRON_SECRET>
  // - x-cron-secret header
  const cronSecret = env.server.cronSecret;
  const auth = req.headers.get("authorization") ?? "";
  const headerSecret = req.headers.get("x-cron-secret") ?? "";
  if (cronSecret && auth === `Bearer ${cronSecret}`) return true;
  if (cronSecret && headerSecret === cronSecret) return true;
  return false;
}

async function handle(req: NextRequest) {
  const session = await getSession();
  const authorized = Boolean(session) || isAuthorized(req);
  if (!authorized) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  const url = new URL(req.url);
  const limitParam = url.searchParams.get("limit");
  const limit = Math.max(1, Math.min(25, Number(limitParam ?? "10") || 10));

  const result = await processQueueBatch(limit);
  if (!result.ok) {
    return NextResponse.json(result, { status: 500 });
  }
  return NextResponse.json(result);
}

export async function POST(req: NextRequest) {
  return handle(req);
}

export async function GET(req: NextRequest) {
  return handle(req);
}
