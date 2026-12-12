import { lookup } from "dns/promises";
import { isIP } from "net";
import { request } from "node:https";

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
  // Only global unicast. Exclude IPv4-compatible/translated and transition
  // ranges, documentation blocks, link-local, unique-local and scoped literals.
  const [first, second] = ip.split(":").map((part) => parseInt(part || "0", 16));
  return ip.includes("%") || first < 0x2000 || first > 0x3fff || first === 0x2002 ||
    (first === 0x2001 && (second < 0x200 || second === 0xdb8));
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

  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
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
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const results = await Promise.race([
      lookup(hostname, { all: true, verbatim: true }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("DNS timeout")), opts?.timeoutMs ?? 3000); }),
    ]);
    if (!results.length) return { ok: false, reason: "Hostname did not resolve." };
    for (const r of results) {
      if (isPrivateIp(r.address)) {
        return { ok: false, reason: "Hostname resolves to a private or local address." };
      }
    }
    return { ok: true, url, addresses: results.map((r) => r.address) };
  } catch {
    return { ok: false, reason: "DNS resolution failed for hostname." };
  } finally {
    clearTimeout(timer);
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

  // Pin the validated DNS answer on the actual socket. Keep the original
  // hostname for TLS and Host, never follow redirects, and bound bytes as read.
  const address = check.addresses[0];
  const family = isIP(address);
  const maxBytes = params.maxBytes ?? 256 * 1024;
  return new Promise((resolve, reject) => {
    const req = request(check.url, {
      method: params.method ?? "POST",
      agent: false,
      family,
      lookup: (_host, _opts, callback) => callback(null, address, family),
      signal: AbortSignal.timeout(params.timeoutMs ?? 8000),
      headers: {
        Accept: "application/json",
        ...(params.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...params.headers,
      },
    }, (res) => {
      const status = res.statusCode ?? 0;
      res.on("error", reject);
      if (status >= 300 && status < 400) {
        res.destroy(new Error("Redirects are blocked."));
        return;
      }
      let bytes = 0;
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => {
        bytes += chunk.length;
        if (bytes > maxBytes) res.destroy(new Error("Response too large."));
        else chunks.push(chunk);
      });
      res.on("end", () => {
        let json: unknown = null;
        try { json = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { /* empty or non-JSON response */ }
        resolve({ status, json });
      });
    });
    req.on("error", reject);
    req.end(params.body !== undefined ? JSON.stringify(params.body) : undefined);
  });
}
