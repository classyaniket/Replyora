import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { isOwnerAuthConfigured } from "@/lib/env";

export async function GET() {
  const session = await getSession();
  return NextResponse.json({
    ok: true,
    authenticated: Boolean(session),
    ownerAuthConfigured: isOwnerAuthConfigured(),
  });
}
