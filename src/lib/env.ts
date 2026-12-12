/**
 * Centralized environment access.
 * - Server-only secrets MUST NOT be prefixed with NEXT_PUBLIC_.
 * - This module is safe to import from server code. Do not import it from
 *   client components except for the explicit public values.
 */

function read(name: string): string | undefined {
  const v = process.env[name];
  if (!v) return undefined;
  const trimmed = v.trim();
  return trimmed.length ? trimmed : undefined;
}

export const env = {
  // Public
  public: {
    appUrl: read("NEXT_PUBLIC_APP_URL") ?? "",
    supabaseUrl: read("NEXT_PUBLIC_SUPABASE_URL") ?? "",
    supabaseAnonKey: read("NEXT_PUBLIC_SUPABASE_ANON_KEY") ?? "",
  },

  // Server-only
  server: {
    sessionSecret: read("APP_SESSION_SECRET"),
    ownerPassword: read("OWNER_PASSWORD"),
    ownerPasswordHash: read("OWNER_PASSWORD_HASH"), // optional alternative
    supabaseServiceRoleKey: read("SUPABASE_SERVICE_ROLE_KEY"),
    metaAppId: read("META_APP_ID"),
    metaAppSecret: read("META_APP_SECRET"),
    metaWebhookVerifyToken: read("META_WEBHOOK_VERIFY_TOKEN"),
    metaGraphApiVersion: read("META_GRAPH_API_VERSION") ?? "v21.0",
    tokenEncryptionKey: read("TOKEN_ENCRYPTION_KEY"),
    cronSecret: read("CRON_SECRET"),
    forceTestMode: read("REPLYORA_FORCE_TEST_MODE") === "true",
    maxSendsPerMinute: Number(read("MAX_SENDS_PER_MINUTE") ?? "20"),
    logLevel: read("LOG_LEVEL") ?? "info",
    flowActions: read("FLOW_ACTIONS"),
    aiChatUrl: read("AI_CHAT_URL"),
    aiApiKey: read("AI_API_KEY"),
    aiModel: read("AI_MODEL"),
  },
};

export function isSupabaseConfigured(): boolean {
  return Boolean(env.public.supabaseUrl && env.public.supabaseAnonKey && env.server.supabaseServiceRoleKey);
}

export function isMetaConfigured(): boolean {
  return Boolean(env.server.metaAppId && env.server.metaAppSecret && env.server.metaWebhookVerifyToken);
}

export function isOwnerAuthConfigured(): boolean {
  return Boolean(env.server.sessionSecret && (env.server.ownerPassword || env.server.ownerPasswordHash));
}

export function isTokenEncryptionConfigured(): boolean {
  return Boolean(env.server.tokenEncryptionKey);
}

export function getAppUrl(): string {
  // Prefer explicit env, fall back to Vercel-provided URL, then localhost.
  if (env.public.appUrl) return env.public.appUrl.replace(/\/$/, "");
  const vercel = read("VERCEL_URL");
  if (vercel) return `https://${vercel.replace(/\/$/, "")}`;
  return "http://localhost:3000";
}

export function getMetaOAuthRedirectUri(): string {
  return `${getAppUrl()}/api/meta/oauth/callback`;
}

export function getWebhookCallbackUrl(): string {
  return `${getAppUrl()}/api/meta/webhook`;
}
