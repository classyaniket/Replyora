import { env } from "@/lib/env";
import { getGraphBaseUrl } from "./constants";
import type { MetaApiErrorResponse } from "./types";

export class MetaGraphError extends Error {
  status: number;
  code?: number;
  subcode?: number;
  type?: string;
  fbtraceId?: string;
  raw?: unknown;

  constructor(message: string, opts: { status: number; code?: number; subcode?: number; type?: string; fbtraceId?: string; raw?: unknown }) {
    super(message);
    this.name = "MetaGraphError";
    this.status = opts.status;
    this.code = opts.code;
    this.subcode = opts.subcode;
    this.type = opts.type;
    this.fbtraceId = opts.fbtraceId;
    this.raw = opts.raw;
  }

  toSafeObject() {
    return {
      name: this.name,
      message: this.message,
      status: this.status,
      code: this.code,
      subcode: this.subcode,
      type: this.type,
      // fbtrace_id is useful for support but not a secret; keep it.
      fbtrace_id: this.fbtraceId,
    };
  }
}

function redactUrl(url: string): string {
  try {
    const u = new URL(url);
    // Never log access tokens.
    if (u.searchParams.has("access_token")) u.searchParams.set("access_token", "REDACTED");
    if (u.searchParams.has("client_secret")) u.searchParams.set("client_secret", "REDACTED");
    return u.toString();
  } catch {
    return "[invalid-url]";
  }
}

async function parseJsonSafe(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { _nonJsonBody: text.slice(0, 500) };
  }
}

export async function graphRequest<T>(params: {
  method: "GET" | "POST" | "DELETE";
  path: string; // e.g. "/me" or "/{ig-user-id}/messages"
  accessToken?: string;
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: Record<string, unknown>;
  baseUrl?: string;
  timeoutMs?: number;
}): Promise<T> {
  const base = params.baseUrl ?? getGraphBaseUrl();
  const url = new URL(`${base}${params.path.startsWith("/") ? "" : "/"}${params.path}`);

  const query = params.query ?? {};
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null) continue;
    url.searchParams.set(k, String(v));
  }
  // Prefer header for access token where possible, but Graph also accepts query param.
  // We'll use Authorization header when we have a token.
  const headers: Record<string, string> = {
    "Accept": "application/json",
  };
  if (params.accessToken) {
    headers["Authorization"] = `Bearer ${params.accessToken}`;
  }
  let body: string | undefined;
  if (params.body) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(params.body);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), params.timeoutMs ?? 20000);
  try {
    const res = await fetch(url.toString(), {
      method: params.method,
      headers,
      body,
      signal: controller.signal,
      cache: "no-store",
    });
    const json = await parseJsonSafe(res);
    if (!res.ok) {
      const err = (json as MetaApiErrorResponse | null)?.error;
      throw new MetaGraphError(err?.message || `Meta Graph API error (${res.status})`, {
        status: res.status,
        code: err?.code,
        subcode: err?.error_subcode,
        type: err?.type,
        fbtraceId: err?.fbtrace_id,
        raw: { url: redactUrl(url.toString()), response: json },
      });
    }
    return json as T;
  } catch (e) {
    if (e instanceof MetaGraphError) throw e;
    if (e instanceof Error && e.name === "AbortError") {
      throw new MetaGraphError("Meta Graph API request timed out.", { status: 408 });
    }
    throw new MetaGraphError(e instanceof Error ? e.message : "Unknown Meta Graph API error.", { status: 500 });
  } finally {
    clearTimeout(timeout);
  }
}

export function isMetaConfiguredForApi(): boolean {
  return Boolean(env.server.metaAppId && env.server.metaAppSecret);
}
