import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { env } from "@/lib/env";

/**
 * AES-256-GCM encryption for access tokens at rest.
 * TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key.
 *
 * Output format (base64): v1.<iv_b64>.<ciphertext_b64>.<tag_b64>
 */

const PREFIX = "v1";

function getKey(): Buffer {
  const raw = env.server.tokenEncryptionKey;
  if (!raw) throw new Error("TOKEN_ENCRYPTION_KEY is not configured.");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) {
    throw new Error("TOKEN_ENCRYPTION_KEY must decode to exactly 32 bytes (base64-encoded).");
  }
  return key;
}

export function encryptToken(plaintext: string): string {
  const key = getKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, iv.toString("base64"), ciphertext.toString("base64"), tag.toString("base64")].join(".");
}

export function decryptToken(encoded: string): string {
  const key = getKey();
  const parts = encoded.split(".");
  if (parts.length !== 4 || parts[0] !== PREFIX) {
    throw new Error("Unsupported encrypted token format.");
  }
  const [, ivB64, ctB64, tagB64] = parts;
  const iv = Buffer.from(ivB64, "base64");
  const ciphertext = Buffer.from(ctB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString("utf8");
}

export function isEncryptedToken(value: string): boolean {
  return value.startsWith(`${PREFIX}.`);
}

export function safeTokenFingerprint(token: string): string {
  // Non-reversible short fingerprint for logs/diagnostics. NOT the token.
  return createHash("sha256").update(token).digest("hex").slice(0, 12);
}
