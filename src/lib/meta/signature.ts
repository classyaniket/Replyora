import { createHmac, timingSafeEqual } from "crypto";
import { env } from "@/lib/env";

/**
 * Verify Meta/Instagram webhook X-Hub-Signature-256 header.
 * Header format: "sha256=<hex_digest>"
 *
 * IMPORTANT: Use the RAW request body bytes/string exactly as received.
 */

export function verifyMetaSignature(rawBody: string, signatureHeader: string | null): boolean {
  const secret = env.server.metaAppSecret;
  if (!secret) return false;
  if (!signatureHeader) return false;

  const [algo, provided] = signatureHeader.split("=");
  if (algo !== "sha256" || !provided) return false;

  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");

  const providedBuf = Buffer.from(provided, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (providedBuf.length !== expectedBuf.length) {
    // Constant-time compare against dummy to reduce timing leak.
    timingSafeEqual(expectedBuf, Buffer.alloc(expectedBuf.length));
    return false;
  }
  return timingSafeEqual(providedBuf, expectedBuf);
}

export function signPayload(rawBody: string, secret: string): string {
  return `sha256=${createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`;
}
