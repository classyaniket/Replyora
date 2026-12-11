import { lookup } from "dns/promises";
import { isIP } from "net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
  "metadata",
  "instance-data",
]);

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // loopback
  if (a === 169 && b === 254) return true; // link-local
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && parts[2] === 2) return true; // 192.0.2.0/24 TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmark
  if (a === 198 && b === 51 && parts[2] === 100) return true; // 198.51.100.0/24
  if (a === 203 && b === 0 && parts[2] === 113) return true; // 203.0.113.0/24
  if (a >= 224) return true; // multicast/reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === "::" || normalized === "::1") return true; // unspecified/loopback
  if (normalized.startsWith("fe80:")) return true; // link-local
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // unique local fc00::/7
  if (normalized.startsWith("ff")) return true; // multicast
  // IPv4-mapped ::ffff:x.x.x.x
  const v4Mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Mapped) return isPrivateIpv4(v4Mapped[1]);
  return false;
}

export function isPrivateIp(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return isPrivateIpv4(ip);
  if (kind === 6) return isPrivateIpv6(ip);
  // Unknown format - treat as unsafe.
  return true;
}

export type SsrfCheckResult = { ok: true; url: URL; addresses: string[] } | { ok: false; reason: string };

/**
 * Validates an owner-configured outbound URL for SSRF safety.
 * - HTTPS only by default.
 * - Blocks localhost/private/link-local/metadata IPs and hostnames.
 * - Resolves DNS and rejects if any resolved address is private.
 */
export async function validateOutboundUrl(
  input: string,
  opts?: { allowHttp?: boolean; timeoutMs?: number },
): Promise<SsrfCheckResult> {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return { ok: false, reason: "Invalid URL." };
  }

  const allowHttp = opts?.allowHttp === true;
  if (!(url.protocol === "https:" || (allowHttp && url.protocol === "http:"))) {
    return { ok: false, reason: "Only HTTPS URLs are allowed." };
  }

  if (url.username || url.password) {
    return { ok: false, reason: "URLs with embedded credentials are not allowed." };
  }

  const hostname = url.hostname.toLowerCase();
  if (!hostname) return { ok: false, reason: "URL hostname is missing." };
  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith(".localhost") || hostname.endsWith(".local") || hostname.endsWith(".internal")) {
    return { ok: false, reason: "This hostname is not allowed." };
  }

  // If hostname is an IP literal, check directly.
  if (isIP(hostname)) {
    if (isPrivateIp(hostname)) return { ok: false, reason: "Private or local IP addresses are not allowed." };
    return { ok: true, url, addresses: [hostname] };
  }

  // Resolve DNS. If any address is private, block.
  try {
    const results = await lookup(hostname, { all: true, verbatim: true });
    if (!results.length) return { ok: false, reason: "Hostname did not resolve." };
    for (const r of results) {
      if (isPrivateIp(r.address)) {
        return { ok: false, reason: "Hostname resolves to a private or local address." };
      }
    }
    return { ok: true, url, addresses: results.map((r) => r.address) };
  } catch {
    return { ok: false, reason: "DNS resolution failed for hostname." };
  }
}

export async function safeFetchJson(params: {
  url: string;
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
  maxBytes?: number;
}): Promise<{ status: number; json: unknown }> {
  const check = await validateOutboundUrl(params.url);
  if (!check.ok) throw new Error(`Blocked outbound URL: ${check.reason}`);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), params.timeoutMs ?? 8000);
  try {
    const res = await fetch(check.url.toString(), {
      method: params.method ?? "POST",
      headers: {
        "Accept": "application/json",
        ...(params.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(params.headers ?? {}),
      },
      body: params.body !== undefined ? JSON.stringify(params.body) : undefined,
      redirect: "manual", // do not follow redirects automatically (redirects can bypass checks)
      signal: controller.signal,
      cache: "no-store",
    });

    // Block redirects to avoid SSRF via redirect.
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (loc) {
        const redir = await validateOutboundUrl(new URL(loc, check.url).toString());
        if (!redir.ok) throw new Error(`Blocked redirect: ${redir.reason}`);
      }
      throw new Error("Redirect responses are not allowed for outbound webhook actions.");
    }

    const maxBytes = params.maxBytes ?? 256 * 1024;
    const buf = await res.arrayBuffer();
    if (buf.byteLength > maxBytes) {
      throw new Error(`Response too large (${buf.byteLength} bytes).`);
    }
    const text = Buffer.from(buf).toString("utf8");
    let json: unknown = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = { _text: text.slice(0, 2000) }; }
    return { status: res.status, json };
  } finally {
    clearTimeout(timeout);
  }
}
