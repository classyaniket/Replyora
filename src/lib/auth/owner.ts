import { timingSafeEqual, createHash } from "crypto";
import { env, isOwnerAuthConfigured } from "@/lib/env";

function safeEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) {
    // Compare against a same-length dummy to reduce length leak, then return false.
    const dummy = Buffer.alloc(aBuf.length);
    timingSafeEqual(aBuf, dummy);
    return false;
  }
  return timingSafeEqual(aBuf, bBuf);
}

function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

/**
 * Validates the owner password.
 *
 * Supported server-side env configurations (never exposed to client):
 * - OWNER_PASSWORD: plain password compared in constant-time.
 * - OWNER_PASSWORD_HASH: SHA-256 hex of the password (preferred over plain).
 *
 * If both are set, OWNER_PASSWORD_HASH takes precedence.
 */
export function verifyOwnerPassword(candidate: string): { ok: boolean; reason?: string } {
  if (!isOwnerAuthConfigured()) {
    return { ok: false, reason: "Owner auth is not configured. Set APP_SESSION_SECRET and OWNER_PASSWORD (or OWNER_PASSWORD_HASH)." };
  }

  const hash = env.server.ownerPasswordHash;
  if (hash) {
    const candidateHash = sha256Hex(candidate);
    // Compare hex strings in constant time.
    const ok = safeEqual(candidateHash.toLowerCase(), hash.toLowerCase());
    return ok ? { ok: true } : { ok: false, reason: "Incorrect password." };
  }

  const expected = env.server.ownerPassword;
  if (!expected) {
    return { ok: false, reason: "Owner password is not configured." };
  }
  const ok = safeEqual(candidate, expected);
  return ok ? { ok: true } : { ok: false, reason: "Incorrect password." };
}

export function getOwnerAuthStatus() {
  return {
    configured: isOwnerAuthConfigured(),
    mode: env.server.ownerPasswordHash ? "password_hash" : env.server.ownerPassword ? "password" : "unconfigured",
  };
}
